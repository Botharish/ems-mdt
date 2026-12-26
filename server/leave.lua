-- Leave requests and their review.

local MAX_DAYS_PER_REQUEST = 30
local MAX_DAYS_AHEAD = 90

-- Whole days from one noon to another. Rounded, so a clock change cannot shift it.
local function daysBetween(fromTime, toTime)
    return math.floor((toTime - fromTime) / 86400 + 0.5)
end

local function noon(day)
    local _, time = MDT.day(day, 'Date')
    return time
end

-- Database rows from ems_mdt_leave -> what the UI shows.
function MDT.leaveRows(rows)
    local ids = {}
    for _, row in ipairs(rows) do
        ids[#ids + 1] = row.profile_id
        ids[#ids + 1] = row.reviewed_by
    end
    local people = MDT.staffMap(ids)

    local list = {}
    for _, row in ipairs(rows) do
        list[#list + 1] = {
            id = row.id,
            staff = people[row.profile_id],
            type = row.type,
            from = row.from_day,
            to = row.to_day,
            days = row.days,
            reason = row.reason,
            status = row.status,
            reviewedBy = row.reviewed_by and people[row.reviewed_by] or nil,
            note = row.note,
            createdAt = row.created_at,
        }
    end
    return list
end

-- Approved days that fall inside the current month.
local function usedThisMonth(profileId)
    local date = os.date('*t')
    local first = os.date('%Y-%m-01')
    local last = os.date('%Y-%m-%d', os.time({ year = date.year, month = date.month + 1, day = 0, hour = 12 }))
    local used = 0
    for _, row in ipairs(MySQL.query.await([[SELECT from_day, to_day FROM ems_mdt_leave
        WHERE profile_id = ? AND status = 'approved' AND from_day <= ? AND to_day >= ?]], { profileId, last, first })) do
        local from = row.from_day > first and row.from_day or first
        local to = row.to_day < last and row.to_day or last
        used = used + daysBetween(noon(from), noon(to)) + 1
    end
    return used
end

local function requireLeave(value)
    return MySQL.single.await('SELECT * FROM ems_mdt_leave WHERE id = ?', { MDT.id(value) })
        or MDT.fail('That leave request no longer exists.')
end

MDT.register('leave:mine', function(ctx)
    return {
        requests = MDT.leaveRows(MySQL.query.await(
            'SELECT * FROM ems_mdt_leave WHERE profile_id = ? ORDER BY id DESC LIMIT 50', { ctx.profile.id })),
        used = usedThisMonth(ctx.profile.id),
        allowed = Config.LeaveDaysPerMonth,
    }
end)

MDT.register('leave:request', function(ctx, data)
    local kind = MDT.pick(data.type, 'Leave type', Config.LeaveTypes, 'code')
    local from, fromTime = MDT.day(data.from, 'First day')
    local to, toTime = MDT.day(data.to, 'Last day')
    local reason = MDT.str(data.reason, 'Reason', 500)

    local days = daysBetween(fromTime, toTime) + 1
    if from < MDT.today() then MDT.fail('Leave cannot start in the past. Choose today or later.') end
    if days < 1 then MDT.fail('The last day must be on or after the first day.') end
    if days > MAX_DAYS_PER_REQUEST then
        MDT.fail(('One request can cover up to %d days. Choose a shorter period.'):format(MAX_DAYS_PER_REQUEST))
    end
    if from > MDT.today(MAX_DAYS_AHEAD) then
        MDT.fail(('Leave can start up to %d days from now.'):format(MAX_DAYS_AHEAD))
    end

    local clash = MySQL.single.await([[SELECT from_day, to_day FROM ems_mdt_leave
        WHERE profile_id = ? AND status IN ('pending', 'approved') AND from_day <= ? AND to_day >= ? LIMIT 1]],
        { ctx.profile.id, to, from })
    if clash then
        MDT.fail(('You already have leave from %s to %s. Cancel it first, or choose other days.'):format(clash.from_day, clash.to_day))
    end

    local id = MySQL.insert.await([[INSERT INTO ems_mdt_leave (profile_id, type, from_day, to_day, days, reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)]], { ctx.profile.id, kind.code, from, to, days, reason, MDT.now() })
    MDT.notify(MDT.leaderIds(ctx.profile.id), {
        kind = 'leave', page = 'supervision', child = 'leave',
        title = ('%s requested leave'):format(ctx.profile.name),
        body = ('%s, %s to %s.'):format(kind.label, from, to),
    })
    MDT.pushAll('leave')
    return { id = id }
end)

MDT.register('leave:cancel', function(ctx, data)
    local row = requireLeave(data.id)
    if row.profile_id ~= ctx.profile.id then MDT.fail('You can only cancel your own leave.') end

    local changed = MySQL.update.await([[UPDATE ems_mdt_leave SET status = 'cancelled'
        WHERE id = ? AND (status = 'pending' OR (status = 'approved' AND from_day > ?))]], { row.id, MDT.today() })
    if changed == 0 then
        MDT.fail('Only pending leave, or approved leave that has not started, can be cancelled.')
    end
    if row.status == 'approved' and row.reviewed_by then
        MDT.notify(row.reviewed_by, {
            kind = 'leave', page = 'supervision', child = 'leave',
            title = ('%s cancelled approved leave'):format(ctx.profile.name),
            body = ('%s to %s.'):format(row.from_day, row.to_day),
        })
    end
    MDT.pushAll('leave')
end)

MDT.register('leave:pending', { leader = true }, function()
    return {
        pending = MDT.leaveRows(MySQL.query.await(
            "SELECT * FROM ems_mdt_leave WHERE status = 'pending' ORDER BY id ASC LIMIT 100")),
        upcoming = MDT.leaveRows(MySQL.query.await(
            "SELECT * FROM ems_mdt_leave WHERE status = 'approved' AND to_day >= ? ORDER BY from_day ASC LIMIT 100", { MDT.today() })),
    }
end)

MDT.register('leave:review', { leader = true }, function(ctx, data)
    if data.decision ~= 'approved' and data.decision ~= 'denied' then MDT.fail('Choose approve or deny.') end
    local note = MDT.str(data.note, 'Note', 255, true)
    local row = requireLeave(data.id)
    if row.profile_id == ctx.profile.id then
        MDT.fail('You cannot review your own leave. Ask another member of leadership.')
    end

    local changed = MySQL.update.await([[UPDATE ems_mdt_leave SET status = ?, reviewed_by = ?, note = NULLIF(?, '')
        WHERE id = ? AND status = 'pending']], { data.decision, ctx.profile.id, note, row.id })
    if changed == 0 then MDT.fail('This request was already reviewed or cancelled.') end

    local period = ('%s to %s'):format(row.from_day, row.to_day)
    MDT.notify(row.profile_id, {
        kind = 'leave', page = 'leave',
        title = data.decision == 'approved' and 'Your leave is approved' or 'Your leave was denied',
        body = note == '' and period .. '.' or ('%s. %s'):format(period, note),
    })
    MDT.log(ctx.profile, data.decision == 'approved' and 'Approved leave' or 'Denied leave', row.profile_id, period)
    MDT.pushAll('leave')
end)
