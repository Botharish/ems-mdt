-- Supervision Desk: what is waiting for leadership, conduct records and the activity log.

local LOG_PAGE = 40

local CONDUCT = {
    commendation = { title = 'You received a commendation', log = 'Added a commendation' },
    warning = { title = 'You received a warning', log = 'Added a warning' },
    strike = { title = 'You received a strike', log = 'Added a strike' },
}

-- Requested training sign-offs for modules that still exist, oldest first.
local function trainingRequests()
    local rows = MySQL.query.await("SELECT profile_id, module_key, updated_at FROM ems_mdt_training WHERE status = 'requested' ORDER BY updated_at ASC LIMIT 100")
    local ids = {}
    for _, row in ipairs(rows) do ids[#ids + 1] = row.profile_id end
    local people, list = MDT.staffMap(ids), {}
    for _, row in ipairs(rows) do
        local module = MDT.find(Config.TrainingModules, 'key', row.module_key)
        if module then
            list[#list + 1] = { staff = people[row.profile_id], key = module.key, label = module.label, updatedAt = row.updated_at }
        end
    end
    return list
end

MDT.register('supervision:overview', { leader = true }, function()
    local onDuty = 0
    for _ in pairs(MDT.bySource) do onDuty = onDuty + 1 end
    local counts = MySQL.single.await([[SELECT
        (SELECT COUNT(*) FROM ems_mdt_leave WHERE status = 'pending') AS pending_leave,
        (SELECT COUNT(*) FROM ems_mdt_reports WHERE status = 'submitted') AS pending_reports,
        (SELECT COUNT(*) FROM ems_mdt_exams WHERE status IN ('requested', 'passed')) AS pending_exams,
        (SELECT COUNT(*) FROM ems_mdt_conduct WHERE type = 'strike' AND active = 1) AS active_strikes]])
    local training = trainingRequests()
    return {
        onDuty = onDuty,
        pendingLeave = tonumber(counts.pending_leave) or 0,
        pendingReports = tonumber(counts.pending_reports) or 0,
        pendingExams = tonumber(counts.pending_exams) or 0,
        pendingTraining = #training,
        activeStrikes = tonumber(counts.active_strikes) or 0,
        training = training,
    }
end)

MDT.register('supervision:reports', { leader = true }, function()
    return MDT.reportRows(MySQL.query.await("SELECT * FROM ems_mdt_reports WHERE status = 'submitted' ORDER BY created_at ASC LIMIT 100"))
end)

-- ───────────────────────── Conduct ─────────────────────────

function MDT.conductRows(rows)
    local ids = {}
    for _, row in ipairs(rows) do
        ids[#ids + 1] = row.profile_id
        ids[#ids + 1] = row.issued_by
    end
    local people, list = MDT.staffMap(ids), {}
    for _, row in ipairs(rows) do
        list[#list + 1] = {
            id = row.id,
            staff = people[row.profile_id],
            type = row.type,
            reason = row.reason,
            issuedBy = people[row.issued_by],
            active = MDT.bool(row.active),
            createdAt = row.created_at,
        }
    end
    return list
end

MDT.register('supervision:conduct', { leader = true }, function()
    return MDT.conductRows(MySQL.query.await('SELECT * FROM ems_mdt_conduct ORDER BY active DESC, created_at DESC LIMIT 200'))
end)

MDT.register('supervision:addConduct', { leader = true }, function(ctx, data)
    local kind = type(data.type) == 'string' and CONDUCT[data.type]
    if not kind then MDT.fail('Choose commendation, warning or strike.') end
    local staff = MDT.requireStaff(data.staffId)
    MDT.requireManage(ctx, staff)
    local reason = MDT.str(data.reason, 'The reason', 500)
    MySQL.insert.await('INSERT INTO ems_mdt_conduct (profile_id, type, reason, issued_by, created_at) VALUES (?, ?, ?, ?, ?)',
        { staff.id, data.type, reason, ctx.profile.id, MDT.now() })
    MDT.notify(staff.id, { kind = 'conduct', page = 'promotion', child = 'overview', title = kind.title, body = reason })
    MDT.log(ctx.profile, kind.log, staff.id, reason)
    MDT.pushAll('promotion')
end)

MDT.register('supervision:removeConduct', { leader = true }, function(ctx, data)
    local row = MySQL.single.await('SELECT * FROM ems_mdt_conduct WHERE id = ?', { MDT.id(data.id) })
    if not row or not MDT.bool(row.active) then MDT.fail('This record was already removed.') end
    local staff = MDT.getStaff(row.profile_id)
    if staff then MDT.requireManage(ctx, staff) end
    MySQL.update.await('UPDATE ems_mdt_conduct SET active = 0 WHERE id = ?', { row.id })
    if staff then
        MDT.notify(staff.id, { kind = 'conduct', page = 'promotion', child = 'overview',
            title = ('A %s was removed from your record'):format(row.type), body = row.reason })
    end
    MDT.log(ctx.profile, ('Removed a %s'):format(row.type), row.profile_id, row.reason)
    MDT.pushAll('promotion')
end)

-- ───────────────────────── Activity log ─────────────────────────

MDT.register('supervision:log', { leader = true }, function(_, data)
    local page = MDT.int(data.page or 1, 'The page', 1, 10000)
    local rows = MySQL.query.await('SELECT * FROM ems_mdt_log ORDER BY id DESC LIMIT ? OFFSET ?', { LOG_PAGE + 1, (page - 1) * LOG_PAGE })
    local ids = {}
    for _, row in ipairs(rows) do
        ids[#ids + 1] = row.actor_id
        if row.target_id then ids[#ids + 1] = row.target_id end
    end
    local people, list = MDT.staffMap(ids), {}
    for i = 1, math.min(#rows, LOG_PAGE) do
        local row = rows[i]
        list[i] = {
            id = row.id,
            actor = people[row.actor_id],
            action = row.action,
            target = row.target_id and people[row.target_id] or nil,
            detail = row.detail,
            createdAt = row.created_at,
        }
    end
    return { rows = list, hasMore = #rows > LOG_PAGE }
end)
