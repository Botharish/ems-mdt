-- Shared server state, permissions, staff profiles, missions and the API router.
-- Every other server file registers its requests with MDT.register.

local ESX = exports['es_extended']:getSharedObject()

MDT = {
    ESX = ESX,
    ready = false,
    api = {},
    bySource = {},   -- [source] = profile of an on-duty medic
    byId = {},       -- [profile id] = the same profile table
    missions = {},   -- [key] = mission row
    leaveHooks = {}, -- functions(profile) called when a medic goes off duty or disconnects
}

if GetCurrentResourceName():find('%s') then
    print('^1[ems_mdt] The resource folder name contains a space, so the tablet cannot load.^7')
    print('^1[ems_mdt] Rename the folder to ems_mdt and restart the server.^7')
end

-- ───────────────────────── Small helpers ─────────────────────────

function MDT.now() return os.time() end

function MDT.today(offsetDays)
    return os.date('%Y-%m-%d', os.time() + (offsetDays or 0) * 86400)
end

-- oxmysql returns TINYINT(1) as a boolean, but be safe with numbers too.
function MDT.bool(v) return v == true or v == 1 or v == '1' end

function MDT.find(list, key, value)
    for _, entry in ipairs(list) do
        if entry[key] == value then return entry end
    end
end

-- Stops the current request and shows the message to the player.
function MDT.fail(message) error({ mdt = message }, 0) end

local function trim(text) return (text:gsub('^%s+', ''):gsub('%s+$', '')) end

-- ───────────────────────── Input checks ─────────────────────────

function MDT.str(value, label, max, optional)
    value = type(value) == 'string' and trim(value) or ''
    if value == '' then
        if optional then return '' end
        MDT.fail(label .. ' is required.')
    end
    if (utf8.len(value) or #value) > max then
        MDT.fail(('%s is too long. The limit is %d characters.'):format(label, max))
    end
    return value
end

function MDT.int(value, label, min, max)
    value = tonumber(value)
    if not value or value ~= math.floor(value) or value < min or value > max then
        MDT.fail(('%s must be a whole number from %d to %d.'):format(label, min, max))
    end
    return math.tointeger(value)
end

function MDT.id(value) return MDT.int(value, 'The selected entry', 1, 2147483647) end

-- list = config list, field = 'code' or 'key'. Returns the matching entry.
function MDT.pick(value, label, list, field)
    return MDT.find(list, field, value) or MDT.fail(label .. ' is not valid.')
end

-- Returns the day string and its unix time at noon.
function MDT.day(value, label)
    local y, m, d = tostring(value or ''):match('^(20%d%d)%-(%d%d)%-(%d%d)$')
    local time = y and os.time({ year = tonumber(y), month = tonumber(m), day = tonumber(d), hour = 12 })
    if not time or os.date('%Y-%m-%d', time) ~= value then MDT.fail(label .. ' is not a valid date.') end
    return value, time
end

-- ───────────────────────── Grades ─────────────────────────

local gradeCache

function MDT.grades()
    if gradeCache then return gradeCache end
    local job = (ESX.GetJobs() or {})[Config.Job]
    local list = {}
    for grade, info in pairs(job and job.grades or {}) do
        list[#list + 1] = { grade = tonumber(grade) or 0, name = info.name, label = info.label }
    end
    table.sort(list, function(a, b) return a.grade < b.grade end)
    if #list > 0 then gradeCache = list end
    return list
end

AddEventHandler('esx:jobsRefreshed', function() gradeCache = nil end)

function MDT.gradeLabel(grade)
    local entry = MDT.find(MDT.grades(), 'grade', grade)
    return entry and entry.label or ('Grade %s'):format(grade)
end

function MDT.nextGrade(grade)
    for _, entry in ipairs(MDT.grades()) do
        if entry.grade > grade then return entry end
    end
end

local function isLeaderGrade(grade)
    if Config.Leadership.MinGrade and grade >= Config.Leadership.MinGrade then return true end
    local entry = MDT.find(MDT.grades(), 'grade', grade)
    for _, name in ipairs(Config.Leadership.GradeNames) do
        if entry and entry.name == name then return true end
    end
    return false
end

-- ───────────────────────── Staff profiles ─────────────────────────

-- What the UI gets for any staff member. Takes a profile or a database row.
function MDT.staffRef(p)
    if not p then return nil end
    return {
        id = p.id,
        name = p.name,
        callsign = p.callsign,
        avatar = p.avatar,
        grade = p.grade,
        rank = MDT.gradeLabel(p.grade),
    }
end

-- Online profile, or the database row. nil if the id does not exist.
function MDT.getStaff(id)
    return MDT.byId[id] or MySQL.single.await('SELECT * FROM ems_mdt_profiles WHERE id = ?', { id })
end

-- Active staff member by id, or stops the request.
function MDT.requireStaff(value)
    local staff = MDT.getStaff(MDT.id(value))
    if not staff or not (staff.source or MDT.bool(staff.active)) then
        MDT.fail('That staff member is no longer in the department.')
    end
    return staff
end

-- { [id] = StaffRef } for a list of ids. nil and duplicate ids are fine.
function MDT.staffMap(ids)
    local map, missing, seen = {}, {}, {}
    for _, id in pairs(ids) do
        if id and not seen[id] then
            seen[id] = true
            if MDT.byId[id] then
                map[id] = MDT.staffRef(MDT.byId[id])
            else
                missing[#missing + 1] = id
            end
        end
    end
    if #missing > 0 then
        for _, row in ipairs(MySQL.query.await('SELECT * FROM ems_mdt_profiles WHERE id IN (?)', { missing })) do
            map[row.id] = MDT.staffRef(row)
        end
    end
    return map
end

-- Leadership cannot act on themselves or on someone of the same or a higher grade.
function MDT.requireManage(ctx, staff)
    if staff.id == ctx.profile.id then MDT.fail('You cannot do this to your own record.') end
    if staff.grade >= ctx.profile.grade then
        MDT.fail('You can only manage staff below your own rank.')
    end
end

local function isOnDuty(xPlayer)
    return xPlayer and xPlayer.job and xPlayer.job.name == Config.Job and xPlayer.job.onDuty ~= false
end

-- MySQL applies the assignments in order, so grade must change after the columns that compare it.
local UPSERT = [[INSERT INTO ems_mdt_profiles (identifier, name, grade, grade_since, is_cadet, joined_at, last_seen, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    ON DUPLICATE KEY UPDATE
        grade_since = IF(grade <> VALUES(grade), VALUES(grade_since), grade_since),
        is_cadet = IF(grade <> VALUES(grade), VALUES(is_cadet), is_cadet),
        name = IF(VALUES(name) = '', name, VALUES(name)),
        grade = VALUES(grade),
        last_seen = GREATEST(last_seen, VALUES(last_seen)),
        active = 1]]

local function upsertParams(identifier, name, grade, lastSeen)
    return { identifier, name, grade, MDT.today(), grade <= Config.CadetMaxGrade and 1 or 0, MDT.now(), lastSeen }
end

local function loadProfile(src)
    local xPlayer = ESX.GetPlayerFromId(src)
    if not isOnDuty(xPlayer) then return nil end
    local identifier = xPlayer.getIdentifier()
    MySQL.query.await(UPSERT, upsertParams(identifier, xPlayer.getName() or '', xPlayer.job.grade, MDT.now()))
    local row = MySQL.single.await('SELECT * FROM ems_mdt_profiles WHERE identifier = ?', { identifier })

    -- The player may have left or been loaded by another request while the database answered.
    if MDT.bySource[src] then return MDT.bySource[src] end
    if not row or not isOnDuty(ESX.GetPlayerFromId(src)) then return nil end

    row.source = src
    row.leader = isLeaderGrade(row.grade)
    MDT.bySource[src] = row
    MDT.byId[row.id] = row
    MDT.pushAll('units')
    return row
end

local function unloadProfile(src)
    local profile = MDT.bySource[src]
    if not profile then return end
    MDT.bySource[src] = nil
    MDT.byId[profile.id] = nil
    for _, hook in ipairs(MDT.leaveHooks) do
        local ok, err = pcall(hook, profile)
        if not ok then print(('^1[ems_mdt] Off-duty cleanup failed: %s^7'):format(tostring(err))) end
    end
    MySQL.update('UPDATE ems_mdt_profiles SET last_seen = ? WHERE id = ?', { MDT.now(), profile.id })
    TriggerClientEvent('ems_mdt:close', src)
    MDT.pushAll('units')
end

function MDT.getProfile(src)
    local profile = MDT.bySource[src]
    if not profile then return loadProfile(src) end
    if not isOnDuty(ESX.GetPlayerFromId(src)) then
        unloadProfile(src)
        return nil
    end
    return profile
end

-- Copies everyone with the EMS job into the staff table, including off-duty and offline medics.
-- last_seen stays 0 until a medic has been on duty with the tablet installed.
local lastSync = 0
function MDT.syncStaff(force)
    if not force and MDT.now() - lastSync < 60 then return end
    lastSync = MDT.now()

    local staff = {} -- [identifier] = { grade, name }
    if Config.MultiJobTable and GetResourceState(Config.MultiJobTable) ~= 'missing' then
        local ok, rows = pcall(MySQL.query.await,
            ('SELECT identifier, grade FROM `%s` WHERE job = ?'):format(Config.MultiJobTable), { Config.Job })
        for _, row in ipairs(ok and rows or {}) do staff[row.identifier] = { grade = row.grade or 0, name = '' } end
    end
    for _, row in ipairs(MySQL.query.await('SELECT identifier, job_grade FROM users WHERE job = ?', { Config.Job })) do
        staff[row.identifier] = { grade = row.job_grade or 0, name = '' }
    end

    local ids = {}
    for identifier in pairs(staff) do ids[#ids + 1] = identifier end
    if #ids > 0 then
        for _, row in ipairs(MySQL.query.await('SELECT identifier, firstname, lastname FROM users WHERE identifier IN (?)', { ids })) do
            if staff[row.identifier] then
                staff[row.identifier].name = trim(('%s %s'):format(row.firstname or '', row.lastname or ''))
            end
        end
    end

    -- Online medics are already up to date in memory.
    for _, profile in pairs(MDT.byId) do
        if not staff[profile.identifier] then ids[#ids + 1] = profile.identifier end
        staff[profile.identifier] = nil
    end

    local queries = {}
    for identifier, info in pairs(staff) do
        queries[#queries + 1] = { query = UPSERT, values = upsertParams(identifier, info.name, info.grade, 0) }
    end
    if #queries > 0 then MySQL.transaction.await(queries) end
    if #ids > 0 then
        MySQL.update.await('UPDATE ems_mdt_profiles SET active = 0 WHERE active = 1 AND identifier NOT IN (?)', { ids })
    end
end

-- Puts a new grade on an online profile, in memory and in the staff table.
local function applyGrade(profile, grade)
    if profile.grade == grade then return end
    profile.grade, profile.grade_since = grade, MDT.today()
    profile.is_cadet = grade <= Config.CadetMaxGrade
    profile.leader = isLeaderGrade(grade)
    MySQL.update.await('UPDATE ems_mdt_profiles SET grade = ?, grade_since = ?, is_cadet = ? WHERE id = ?',
        { grade, profile.grade_since, profile.is_cadet and 1 or 0, profile.id })
    MDT.push(profile, 'me')
    MDT.pushAll('units')
end

-- Changes a medic's grade online or offline and keeps every table in step.
function MDT.setGrade(staff, grade)
    local xPlayer = ESX.GetPlayerFromIdentifier(staff.identifier)
    if xPlayer and xPlayer.job.name == Config.Job then
        xPlayer.setJob(Config.Job, grade, xPlayer.job.onDuty) -- also triggers esx:setJob below
    else
        MySQL.update.await('UPDATE users SET job_grade = ? WHERE identifier = ? AND job = ?', { grade, staff.identifier, Config.Job })
    end
    if Config.MultiJobTable and GetResourceState(Config.MultiJobTable) ~= 'missing' then
        pcall(MySQL.update.await, ('UPDATE `%s` SET grade = ? WHERE identifier = ? AND job = ?'):format(Config.MultiJobTable),
            { grade, staff.identifier, Config.Job })
    end
    local online = MDT.byId[staff.id]
    if online then
        applyGrade(online, grade)
    else
        MySQL.update.await('UPDATE ems_mdt_profiles SET grade = ?, grade_since = ?, is_cadet = ? WHERE id = ?',
            { grade, MDT.today(), grade <= Config.CadetMaxGrade and 1 or 0, staff.id })
    end
end

-- ───────────────────────── Messages to the UI ─────────────────────────

-- target = an online profile or a player source.
-- Topics: dispatch, units, notifications, mail, court, me, leave, reports, promotion, cadets.
function MDT.push(target, topic, data)
    local src = type(target) == 'table' and target.source or target
    if type(src) == 'number' then TriggerClientEvent('ems_mdt:push', src, topic, data) end
end

function MDT.pushAll(topic, data)
    for src in pairs(MDT.bySource) do TriggerClientEvent('ems_mdt:push', src, topic, data) end
end

-- ids = one profile id or a list. note = { kind, title, body, page?, child? }
function MDT.notify(ids, note)
    if type(ids) ~= 'table' then ids = { ids } end
    for _, id in ipairs(ids) do
        MySQL.insert.await([[INSERT INTO ems_mdt_notifications (profile_id, kind, title, body, link_page, link_child, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)]], { id, note.kind, note.title, note.body or '', note.page, note.child, MDT.now() })
        if MDT.byId[id] then
            MDT.push(MDT.byId[id], 'notifications', { kind = note.kind, title = note.title, body = note.body or '' })
        end
    end
end

-- Profile ids of all active leadership, online or not.
function MDT.leaderIds(exceptId)
    local ids = {}
    for _, row in ipairs(MySQL.query.await('SELECT id, grade FROM ems_mdt_profiles WHERE active = 1')) do
        if row.id ~= exceptId and isLeaderGrade(row.grade) then ids[#ids + 1] = row.id end
    end
    return ids
end

function MDT.log(actor, action, targetId, detail)
    MySQL.insert('INSERT INTO ems_mdt_log (actor_id, action, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?)',
        { actor.id, action, targetId, detail or '', MDT.now() })
end

-- ───────────────────────── Activity and missions ─────────────────────────

function MDT.reloadMissions()
    local missions = {}
    for _, row in ipairs(MySQL.query.await('SELECT * FROM ems_mdt_missions')) do
        row.enabled = MDT.bool(row.enabled)
        missions[row.mission_key] = row
    end
    MDT.missions = missions
end

local function missionPeriod(mission, profile)
    return mission.kind == 'task' and MDT.today() or ('g%d'):format(profile.grade)
end

-- { tasks = {Mission}, missions = {Mission}, done, total, completion (0-100) }
-- tasks stays empty while Config.DailyTasks is off.
function MDT.missionState(profile)
    local amounts, finished = {}, {}
    for _, row in ipairs(MySQL.query.await([[SELECT metric, SUM(IF(day = ?, amount, 0)) AS today, SUM(IF(day >= ?, amount, 0)) AS since
        FROM ems_mdt_activity WHERE profile_id = ? GROUP BY metric]], { MDT.today(), profile.grade_since, profile.id })) do
        amounts[row.metric] = { task = tonumber(row.today) or 0, mission = tonumber(row.since) or 0 }
    end
    for _, row in ipairs(MySQL.query.await('SELECT mission_key, period FROM ems_mdt_mission_log WHERE profile_id = ? AND period IN (?)',
        { profile.id, { MDT.today(), ('g%d'):format(profile.grade) } })) do
        finished[row.mission_key .. '|' .. row.period] = true
    end

    local state = { tasks = {}, missions = {}, done = 0, total = 0, completion = 0 }
    for key, mission in pairs(MDT.missions) do
        if mission.enabled and (mission.kind ~= 'task' or Config.DailyTasks) then
            local done = finished[key .. '|' .. missionPeriod(mission, profile)] or false
            local progress = amounts[mission.metric] and amounts[mission.metric][mission.kind] or 0
            local list = mission.kind == 'task' and state.tasks or state.missions
            list[#list + 1] = {
                key = key, kind = mission.kind, label = mission.label, description = mission.description,
                metric = mission.metric, target = mission.target, done = done,
                progress = done and mission.target or math.min(progress, mission.target),
            }
            if mission.kind == 'mission' then
                state.total = state.total + 1
                if done then state.done = state.done + 1 end
            end
        end
    end
    local function byLabel(a, b) return a.label < b.label end
    table.sort(state.tasks, byLabel)
    table.sort(state.missions, byLabel)
    if state.total > 0 then state.completion = math.floor(state.done / state.total * 100 + 0.5) end
    return state
end

-- Adds to a metric from Config.Metrics, then completes every task or mission it finishes.
function MDT.track(profileId, metric, amount)
    MySQL.query.await([[INSERT INTO ems_mdt_activity (profile_id, day, metric, amount) VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE amount = amount + VALUES(amount)]], { profileId, MDT.today(), metric, amount })
    local profile = MDT.getStaff(profileId)
    if not profile then return end
    local state = MDT.missionState(profile)
    for _, list in ipairs({ state.tasks, state.missions }) do
        for _, mission in ipairs(list) do
            if mission.metric == metric and not mission.done and mission.progress >= mission.target then
                -- INSERT IGNORE returns id 0 when it was already completed in this period.
                local id = MySQL.insert.await(
                    'INSERT IGNORE INTO ems_mdt_mission_log (profile_id, mission_key, period, completed_at) VALUES (?, ?, ?, ?)',
                    { profileId, mission.key, missionPeriod(mission, profile), MDT.now() })
                if id and id > 0 then
                    MDT.push(MDT.byId[profileId], 'me')
                    MDT.notify(profileId, {
                        kind = 'promotion', page = 'missions', body = mission.description,
                        title = ('%s complete: %s'):format(mission.kind == 'task' and 'Daily task' or 'Mission', mission.label),
                    })
                end
            end
        end
    end
end

-- ───────────────────────── API router ─────────────────────────

-- MDT.register('leave:mine', function(ctx, data) return {...} end)
-- MDT.register('leave:review', { leader = true }, function(ctx, data) ... end)
-- ctx = { src, profile }
function MDT.register(name, options, fn)
    if type(options) == 'function' then options, fn = {}, options end
    MDT.api[name] = { leader = options.leader, fn = fn }
end

local windows = {}
local function isThrottled(src)
    local now = GetGameTimer()
    local window = windows[src]
    if not window or now - window.start > 5000 then
        windows[src] = { start = now, count = 1 }
        return false
    end
    window.count = window.count + 1
    return window.count > 60
end

lib.callback.register('ems_mdt:api', function(src, name, data)
    if not MDT.ready then return { ok = false, error = 'The tablet is still starting. Try again in a few seconds.' } end
    if isThrottled(src) then return { ok = false, error = 'Too many requests. Wait a few seconds.' } end
    local route = type(name) == 'string' and MDT.api[name]
    if not route then return { ok = false, error = 'This feature is not available.' } end

    local ok, result = pcall(function()
        local profile = MDT.getProfile(src)
        if not profile then MDT.fail('You are not on duty with EMS.') end
        if route.leader and not profile.leader then MDT.fail('Only leadership can do this.') end
        return route.fn({ src = src, profile = profile }, type(data) == 'table' and data or {})
    end)
    if ok then
        if result == nil then result = true end
        return { ok = true, data = result }
    end
    if type(result) == 'table' and result.mdt then return { ok = false, error = result.mdt } end
    print(('^1[ems_mdt] %s failed: %s^7'):format(name, tostring(result)))
    return { ok = false, error = 'The server could not finish this. Check the server console.' }
end)

local function meData(profile)
    local me = MDT.staffRef(profile)
    me.leader = profile.leader
    me.cadet = MDT.bool(profile.is_cadet)
    me.status = profile.status
    me.unitId = profile.unit_id
    return me
end

local function unreadCounts(profile)
    return {
        notifications = MySQL.scalar.await('SELECT COUNT(*) FROM ems_mdt_notifications WHERE profile_id = ? AND is_read = 0', { profile.id }) or 0,
        mail = MySQL.scalar.await('SELECT COUNT(*) FROM ems_mdt_mail WHERE recipient_id = ? AND is_read = 0 AND recipient_deleted = 0', { profile.id }) or 0,
    }
end

MDT.register('bootstrap', function(ctx)
    return {
        me = meData(ctx.profile),
        unread = unreadCounts(ctx.profile),
        meta = {
            department = Config.Department,
            ratings = Config.RatingPrompt, -- false = "Coming soon" on the Dashboard
            tasks = Config.DailyTasks,     -- false = "Coming soon" on the Dashboard
            statuses = Config.Statuses,
            priorities = Config.Priorities,
            callStates = Config.CallStates,
            outcomes = Config.CallOutcomes,
            reportTypes = Config.ReportTypes,
            leaveTypes = Config.LeaveTypes,
            awardTypes = Config.AwardTypes,
            courtStatuses = Config.CourtStatuses,
            metrics = Config.Metrics,
            trainingModules = Config.TrainingModules,
            jobGuide = Config.JobGuide,
            grades = MDT.grades(),
            promotion = Config.Promotion,
        },
    }
end)

-- Small refresh after a 'me', 'notifications' or 'mail' push.
MDT.register('me', function(ctx)
    return { me = meData(ctx.profile), unread = unreadCounts(ctx.profile) }
end)

-- Everyone active, for staff pickers.
MDT.register('staff:list', function()
    MDT.syncStaff()
    local list = {}
    for _, row in ipairs(MySQL.query.await('SELECT * FROM ems_mdt_profiles WHERE active = 1 ORDER BY grade DESC, name ASC')) do
        list[#list + 1] = MDT.staffRef(MDT.byId[row.id] or row)
    end
    return list
end)

-- ───────────────────────── Player events ─────────────────────────

AddEventHandler('esx:setJob', function(src, job)
    if job.name ~= Config.Job or job.onDuty == false then return unloadProfile(src) end
    if not MDT.ready then return end
    local profile = MDT.bySource[src]
    if profile then applyGrade(profile, job.grade) else loadProfile(src) end
end)

AddEventHandler('esx:playerLoaded', function(src)
    if MDT.ready then loadProfile(src) end
end)

-- ESX triggers this on disconnect and on a character switch, before it saves the player.
AddEventHandler('esx:playerDropped', function(src)
    unloadProfile(src)
end)

AddEventHandler('playerDropped', function()
    local src = source
    windows[src] = nil
    unloadProfile(src)
end)

MySQL.ready(function()
    for _, statement in ipairs(Schema) do MySQL.query.await(statement) end
    for _, m in ipairs(Config.Missions) do
        MySQL.query.await([[INSERT IGNORE INTO ems_mdt_missions (mission_key, kind, label, description, metric, target)
            VALUES (?, ?, ?, ?, ?, ?)]], { m.key, m.kind, m.label, m.description, m.metric, m.target })
    end
    MDT.reloadMissions()
    MDT.syncStaff(true)
    MDT.ready = true -- before the loop, so nobody who joins during it is missed

    local count = 0
    for _, xPlayer in pairs(ESX.GetExtendedPlayers('job', Config.Job)) do
        if loadProfile(xPlayer.source) then count = count + 1 end
    end
    print(('^2[ems_mdt] Ready. %d medics on duty.^7'):format(count))
end)

-- Duty time, every 10 minutes.
CreateThread(function()
    while true do
        Wait(600000)
        -- Copy the sources first: medics can come and go while the queries run.
        local sources = {}
        for src in pairs(MDT.bySource) do sources[#sources + 1] = src end
        for _, src in ipairs(sources) do
            local ok, err = pcall(function()
                local profile = MDT.getProfile(src)
                if profile then MDT.track(profile.id, 'duty_minutes', 10) end
            end)
            if not ok then print(('^1[ems_mdt] Duty time failed: %s^7'):format(tostring(err))) end
        end
    end
end)
