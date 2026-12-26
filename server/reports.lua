-- Medical reports and the medic's own missions.
--
-- A report counts once per medic and call:
--   straight away, if it is linked to a call the medic was on and did not open themselves;
--   otherwise when leadership approves it.

-- Database rows -> [Report]. Also used by the roster and the supervision desk.
function MDT.reportRows(rows)
    local staffIds, callIds, titles = {}, {}, {}
    for _, row in ipairs(rows) do
        staffIds[#staffIds + 1] = row.author_id
        staffIds[#staffIds + 1] = row.reviewed_by
        if row.call_id then
            local live = MDT.calls[row.call_id]
            if live then titles[row.call_id] = live.title else callIds[#callIds + 1] = row.call_id end
        end
    end
    if #callIds > 0 then
        for _, call in ipairs(MySQL.query.await('SELECT id, title FROM ems_mdt_calls WHERE id IN (?)', { callIds })) do
            titles[call.id] = call.title
        end
    end

    local staff = MDT.staffMap(staffIds)
    local list = {}
    for index, row in ipairs(rows) do
        list[index] = {
            id = row.id, author = staff[row.author_id], callId = row.call_id, callTitle = row.call_id and titles[row.call_id] or nil,
            type = row.type, patient = row.patient, summary = row.summary, treatment = row.treatment, status = row.status,
            reviewedBy = row.reviewed_by and staff[row.reviewed_by] or nil, note = row.note, createdAt = row.created_at,
        }
    end
    return list
end

-- ───────────────────────── Counting reports ─────────────────────────

local claimed = {} -- ['medic:call'] = true once that pair was decided

-- True only the first time for a medic and call, also when two requests arrive together.
local function claimCall(authorId, callId)
    local key = ('%d:%d'):format(authorId, callId)
    if claimed[key] then return false end
    claimed[key] = true
    return not MySQL.scalar.await('SELECT id FROM ems_mdt_reports WHERE author_id = ? AND call_id = ? AND rewarded = 1 LIMIT 1',
        { authorId, callId })
end

local function countReport(reportId, authorId)
    local changed = MySQL.update.await('UPDATE ems_mdt_reports SET rewarded = 1 WHERE id = ? AND rewarded = 0', { reportId })
    if changed == 0 then return end
    MDT.track(authorId, 'reports_filed', 1)
end

-- Stops the request unless the medic was on the call. Returns the profile id that opened it, if any.
local function requireOwnCall(profileId, callId)
    local live = MDT.calls[callId]
    if live then
        if not MDT.isResponder(callId, profileId) then MDT.fail('You are not on that call.') end
        return live.createdBy
    end
    local row = MySQL.single.await([[SELECT c.created_by FROM ems_mdt_calls c
        JOIN ems_mdt_call_responders r ON r.call_id = c.id AND r.profile_id = ? WHERE c.id = ?]], { profileId, callId })
    if not row then MDT.fail('You were not on that call.') end
    return row.created_by
end

-- ───────────────────────── Requests ─────────────────────────

local function readForm(data)
    return MDT.pick(data.type, 'Report type', Config.ReportTypes, 'code').code,
        MDT.str(data.patient, 'Patient', 80),
        MDT.str(data.summary, 'Summary', 4000),
        MDT.str(data.treatment, 'Treatment', 4000, true)
end

MDT.register('reports:list', function(ctx, data)
    local rows
    if data.scope == 'all' then
        if not ctx.profile.leader then MDT.fail('Only leadership can read all reports.') end
        rows = MySQL.query.await('SELECT * FROM ems_mdt_reports ORDER BY id DESC LIMIT 100')
    else
        rows = MySQL.query.await('SELECT * FROM ems_mdt_reports WHERE author_id = ? ORDER BY id DESC LIMIT 100', { ctx.profile.id })
    end
    return MDT.reportRows(rows)
end)

MDT.register('reports:create', function(ctx, data)
    local authorId = ctx.profile.id
    local kind, patient, summary, treatment = readForm(data)
    local callId, openedBy
    if data.callId ~= nil then
        callId = MDT.id(data.callId)
        openedBy = requireOwnCall(authorId, callId)
    end

    local id = MySQL.insert.await([[INSERT INTO ems_mdt_reports (author_id, call_id, type, patient, summary, treatment, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)]], { authorId, callId, kind, patient, summary, treatment, MDT.now() })
    MDT.pushAll('reports')
    if callId and openedBy ~= authorId and claimCall(authorId, callId) then countReport(id, authorId) end
    return { id = id }
end)

MDT.register('reports:update', function(ctx, data)
    local id = MDT.id(data.id)
    local kind, patient, summary, treatment = readForm(data)
    local changed = MySQL.update.await([[UPDATE ems_mdt_reports
        SET type = ?, patient = ?, summary = ?, treatment = ?, status = 'submitted', reviewed_by = NULL, note = NULL
        WHERE id = ? AND author_id = ? AND status = 'returned']], { kind, patient, summary, treatment, id, ctx.profile.id })
    if changed == 0 then MDT.fail('You can only edit your own reports after they are returned to you.') end
    MDT.pushAll('reports')
end)

MDT.register('reports:review', { leader = true }, function(ctx, data)
    local id = MDT.id(data.id)
    local note = MDT.str(data.note, 'Note', 255, true)
    if data.decision ~= 'approved' and data.decision ~= 'returned' then MDT.fail('Choose approve or return.') end
    local report = MySQL.single.await('SELECT author_id, call_id, patient FROM ems_mdt_reports WHERE id = ?', { id })
    if not report then MDT.fail('That report no longer exists.') end
    if report.author_id == ctx.profile.id then MDT.fail('Someone else in leadership has to review your own report.') end

    -- The status check in the query stops two supervisors from reviewing the same report.
    local changed = MySQL.update.await([[UPDATE ems_mdt_reports SET status = ?, reviewed_by = ?, note = ?
        WHERE id = ? AND status = 'submitted']], { data.decision, ctx.profile.id, note ~= '' and note or nil, id })
    if changed == 0 then MDT.fail('That report was already reviewed.') end
    MDT.pushAll('reports')

    local approved = data.decision == 'approved'
    if approved and (not report.call_id or claimCall(report.author_id, report.call_id)) then
        countReport(id, report.author_id)
    end
    MDT.notify(report.author_id, {
        kind = 'report', page = 'reports', body = note,
        title = approved and ('Report %d was approved'):format(id) or ('Report %d was returned to you'):format(id),
    })
    MDT.log(ctx.profile, approved and 'Approved a report' or 'Returned a report', report.author_id,
        ('Report %d, patient %s'):format(id, report.patient))
end)

MDT.register('missions:list', function(ctx)
    return MDT.missionState(ctx.profile)
end)
