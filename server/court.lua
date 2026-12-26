-- Court hearings, called staff and their statements.

local MAX_CALLED_STAFF = 20
local MAX_DAYS_AHEAD = 180

local function requireCase(value)
    return MySQL.single.await('SELECT * FROM ems_mdt_court_cases WHERE id = ?', { MDT.id(value) })
        or MDT.fail('That case no longer exists.')
end

local function requireOpen(case)
    if case.status == 'closed' then MDT.fail('This case is closed. Leadership can reopen it by changing its status.') end
end

local function isCalled(caseId, profileId)
    return MySQL.scalar.await('SELECT 1 FROM ems_mdt_court_staff WHERE case_id = ? AND profile_id = ?', { caseId, profileId }) ~= nil
end

local function calledIds(caseId, exceptId)
    local ids = {}
    for _, row in ipairs(MySQL.query.await('SELECT profile_id FROM ems_mdt_court_staff WHERE case_id = ?', { caseId })) do
        if row.profile_id ~= exceptId then ids[#ids + 1] = row.profile_id end
    end
    return ids
end

-- A new hearing must be ahead of now. An unchanged one may be in the past, so an old case can still be closed.
local function hearingTime(value, unchanged)
    local time = math.tointeger(tonumber(value))
    if time and time == unchanged then return time end
    if not time or time < MDT.now() - 300 or time > MDT.now() + MAX_DAYS_AHEAD * 86400 then
        MDT.fail(('Choose a hearing time within the next %d days.'):format(MAX_DAYS_AHEAD))
    end
    return time
end

-- Database rows from ems_mdt_court_cases -> what the UI shows.
local function caseRows(rows, profile)
    if #rows == 0 then return {} end
    local caseIds, staffIds, called, statements = {}, {}, {}, {}
    for _, row in ipairs(rows) do caseIds[#caseIds + 1] = row.id end

    local calledRows = MySQL.query.await('SELECT case_id, profile_id, response FROM ems_mdt_court_staff WHERE case_id IN (?)', { caseIds })
    for _, row in ipairs(calledRows) do
        staffIds[#staffIds + 1] = row.profile_id
        called[row.case_id] = called[row.case_id] or {}
        table.insert(called[row.case_id], row)
    end
    for _, row in ipairs(MySQL.query.await(
        'SELECT case_id, COUNT(*) AS total FROM ems_mdt_court_statements WHERE case_id IN (?) GROUP BY case_id', { caseIds })) do
        statements[row.case_id] = tonumber(row.total)
    end
    local people = MDT.staffMap(staffIds)

    local list = {}
    for _, row in ipairs(rows) do
        local case = {
            id = row.id,
            title = row.title,
            hearingAt = row.hearing_at,
            location = row.location,
            judge = row.judge,
            status = row.status,
            staff = {},
            statements = statements[row.id] or 0,
            mine = false,
        }
        for _, entry in ipairs(called[row.id] or {}) do
            if entry.profile_id == profile.id then case.mine, case.response = true, entry.response end
            if people[entry.profile_id] then
                -- Copy: the same person can be called to several cases with different responses.
                local person = { response = entry.response }
                for key, value in pairs(people[entry.profile_id]) do person[key] = value end
                case.staff[#case.staff + 1] = person
            end
        end
        list[#list + 1] = case
    end
    return list
end

-- Open cases first by hearing time, then closed ones, newest first.
MDT.register('court:list', function(ctx)
    return caseRows(MySQL.query.await([[SELECT * FROM ems_mdt_court_cases
        ORDER BY status = 'closed', IF(status = 'closed', -hearing_at, hearing_at) LIMIT 100]]), ctx.profile)
end)

MDT.register('court:get', function(ctx, data)
    local row = requireCase(data.id)
    local case = caseRows({ row }, ctx.profile)[1]
    case.summary = row.summary
    case.verdict = row.verdict
    case.statementList = {}

    local rows = MySQL.query.await('SELECT * FROM ems_mdt_court_statements WHERE case_id = ? ORDER BY id ASC', { row.id })
    local ids = {}
    for _, statement in ipairs(rows) do ids[#ids + 1] = statement.profile_id end
    local people = MDT.staffMap(ids)
    for _, statement in ipairs(rows) do
        case.statementList[#case.statementList + 1] = {
            id = statement.id,
            staff = people[statement.profile_id],
            body = statement.body,
            createdAt = statement.created_at,
        }
    end
    return case
end)

MDT.register('court:create', { leader = true }, function(ctx, data)
    local title = MDT.str(data.title, 'Title', 120)
    local hearingAt = hearingTime(data.hearingAt)
    local location = MDT.str(data.location, 'Location', 120, true)
    local judge = MDT.str(data.judge, 'Judge', 80, true)
    local summary = MDT.str(data.summary, 'Summary', 5000)

    local ids, seen = {}, {}
    for _, value in ipairs(type(data.staffIds) == 'table' and data.staffIds or {}) do
        local id = MDT.id(value)
        if not seen[id] then
            seen[id] = true
            ids[#ids + 1] = id
        end
        if #ids > MAX_CALLED_STAFF then MDT.fail(('You can call up to %d staff to one case.'):format(MAX_CALLED_STAFF)) end
    end
    if #ids > 0 then
        local active = MySQL.query.await('SELECT id FROM ems_mdt_profiles WHERE active = 1 AND id IN (?)', { ids })
        if #active ~= #ids then MDT.fail('One of the called staff is no longer in the department. Choose the staff again.') end
    end

    local id = MySQL.insert.await([[INSERT INTO ems_mdt_court_cases (title, hearing_at, location, judge, summary, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)]], { title, hearingAt, location, judge, summary, ctx.profile.id, MDT.now() })
    if #ids > 0 then
        local queries = {}
        for _, staffId in ipairs(ids) do
            queries[#queries + 1] = {
                query = 'INSERT INTO ems_mdt_court_staff (case_id, profile_id) VALUES (?, ?)',
                values = { id, staffId },
            }
        end
        if not MySQL.transaction.await(queries) then
            MySQL.update.await('DELETE FROM ems_mdt_court_cases WHERE id = ?', { id })
            MDT.fail('The case was not saved. Try again.')
        end
    end

    -- The creator does not need to be told about their own case.
    MDT.notify(calledIds(id, ctx.profile.id), {
        kind = 'court', page = 'court',
        title = 'You are called to a court hearing',
        body = ('%s. Open Court to see the time and to respond.'):format(title),
    })
    MDT.log(ctx.profile, 'Opened a court case', nil, title)
    MDT.pushAll('court')
    return { id = id }
end)

MDT.register('court:respond', function(ctx, data)
    if data.response ~= 'confirmed' and data.response ~= 'excused' then MDT.fail('Choose whether you will attend.') end
    local case = requireCase(data.id)
    requireOpen(case)
    if not isCalled(case.id, ctx.profile.id) then MDT.fail('You are not called to this case.') end

    MySQL.update.await('UPDATE ems_mdt_court_staff SET response = ? WHERE case_id = ? AND profile_id = ?',
        { data.response, case.id, ctx.profile.id })
    if case.created_by ~= ctx.profile.id then
        MDT.notify(case.created_by, {
            kind = 'court', page = 'court',
            title = (data.response == 'confirmed' and '%s will attend the hearing' or '%s asked to be excused'):format(ctx.profile.name),
            body = case.title,
        })
    end
    MDT.pushAll('court')
end)

MDT.register('court:statement', function(ctx, data)
    local body = MDT.str(data.body, 'Statement', 5000)
    local case = requireCase(data.id)
    requireOpen(case)
    if not ctx.profile.leader and not isCalled(case.id, ctx.profile.id) then
        MDT.fail('Only called staff and leadership can add a statement.')
    end

    MySQL.insert.await('INSERT INTO ems_mdt_court_statements (case_id, profile_id, body, created_at) VALUES (?, ?, ?, ?)',
        { case.id, ctx.profile.id, body, MDT.now() })
    if case.created_by ~= ctx.profile.id then
        MDT.notify(case.created_by, {
            kind = 'court', page = 'court',
            title = ('%s added a court statement'):format(ctx.profile.name),
            body = case.title,
        })
    end
    MDT.pushAll('court')
end)

MDT.register('court:update', { leader = true }, function(ctx, data)
    local status = MDT.pick(data.status, 'Status', Config.CourtStatuses, 'code')
    local verdict = MDT.str(data.verdict, 'Verdict', 500, true)
    local case = requireCase(data.id)
    local hearingAt = hearingTime(data.hearingAt, case.hearing_at)

    MySQL.update.await("UPDATE ems_mdt_court_cases SET status = ?, hearing_at = ?, verdict = NULLIF(?, '') WHERE id = ?",
        { status.code, hearingAt, verdict, case.id })

    local changes = {}
    if status.code ~= case.status then changes[#changes + 1] = ('status is now %s'):format(status.label) end
    if hearingAt ~= case.hearing_at then changes[#changes + 1] = 'the hearing time changed' end
    if verdict ~= '' and verdict ~= case.verdict then changes[#changes + 1] = 'a verdict was recorded' end
    if #changes > 0 then
        local summary = ('%s: %s'):format(case.title, table.concat(changes, ', '))
        MDT.notify(calledIds(case.id, ctx.profile.id), {
            kind = 'court', page = 'court', title = 'A court case you are called to was updated', body = summary .. '.',
        })
        MDT.log(ctx.profile, 'Updated a court case', nil, summary)
    end
    MDT.pushAll('court')
end)
