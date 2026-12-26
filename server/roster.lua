-- Staff roster for leadership: activity, records, callsigns and grades.

local PERIOD_DAYS = 30

-- Rows from ems_mdt_profiles (or online profiles) -> roster rows with the last 30 days of activity.
local function rosterRows(rows)
    if #rows == 0 then return {} end
    local ids, activity, ratings, strikes = {}, {}, {}, {}
    for _, row in ipairs(rows) do ids[#ids + 1] = row.id end

    for _, row in ipairs(MySQL.query.await([[SELECT profile_id,
            SUM(IF(metric = 'duty_minutes', amount, 0)) AS duty,
            SUM(IF(metric = 'calls_completed', amount, 0)) AS calls,
            SUM(IF(metric = 'reports_filed', amount, 0)) AS reports
        FROM ems_mdt_activity
        WHERE profile_id IN (?) AND day >= ? AND metric IN ('duty_minutes', 'calls_completed', 'reports_filed')
        GROUP BY profile_id]], { ids, MDT.today(1 - PERIOD_DAYS) })) do
        activity[row.profile_id] = row
    end
    for _, row in ipairs(MySQL.query.await([[SELECT profile_id, AVG(stars) AS average FROM ems_mdt_ratings
        WHERE profile_id IN (?) AND created_at >= ? GROUP BY profile_id]], { ids, MDT.now() - PERIOD_DAYS * 86400 })) do
        ratings[row.profile_id] = tonumber(row.average)
    end
    for _, row in ipairs(MySQL.query.await([[SELECT profile_id, COUNT(*) AS total FROM ems_mdt_conduct
        WHERE profile_id IN (?) AND type = 'strike' AND active = 1 GROUP BY profile_id]], { ids })) do
        strikes[row.profile_id] = tonumber(row.total)
    end

    local list = {}
    for _, row in ipairs(rows) do
        local online = MDT.byId[row.id]
        local counts = activity[row.id] or {}
        local entry = MDT.staffRef(online or row)
        entry.online = online ~= nil
        entry.status = online and online.status or nil
        entry.lastSeen = online and MDT.now() or row.last_seen
        entry.joinedAt = row.joined_at
        entry.cadet = MDT.bool((online or row).is_cadet)
        entry.dutyMinutes = tonumber(counts.duty) or 0
        entry.calls = tonumber(counts.calls) or 0
        entry.reports = tonumber(counts.reports) or 0
        entry.rating = ratings[row.id]
        entry.strikes = strikes[row.id] or 0
        list[#list + 1] = entry
    end
    return list
end

MDT.register('roster:list', { leader = true }, function()
    MDT.syncStaff()
    return rosterRows(MySQL.query.await('SELECT * FROM ems_mdt_profiles WHERE active = 1 ORDER BY grade DESC, name ASC'))
end)

MDT.register('roster:get', { leader = true }, function(ctx, data)
    local staff = MDT.requireStaff(data.id)
    local entry = rosterRows({ staff })[1]
    entry.canManage = staff.id ~= ctx.profile.id and staff.grade < ctx.profile.grade

    local function latest(tableName, column)
        return MySQL.query.await(('SELECT * FROM %s WHERE %s = ? ORDER BY id DESC LIMIT 10'):format(tableName, column), { staff.id })
    end
    entry.awards = MDT.awardRows(latest('ems_mdt_awards', 'profile_id'))
    entry.conduct = MDT.conductRows(latest('ems_mdt_conduct', 'profile_id'))
    entry.reportsRecent = MDT.reportRows(latest('ems_mdt_reports', 'author_id'))
    entry.leave = MDT.leaveRows(latest('ems_mdt_leave', 'profile_id'))
    return entry
end)

-- An empty callsign removes it. Leadership may also set their own.
MDT.register('roster:callsign', { leader = true }, function(ctx, data)
    local staff = MDT.requireStaff(data.id)
    if staff.id ~= ctx.profile.id then MDT.requireManage(ctx, staff) end
    local callsign = MDT.str(data.callsign, 'Callsign', 12, true):upper()
    if callsign:find('[^%w%-]') then MDT.fail('A callsign can only use letters, numbers and dashes, for example M-07.') end

    if callsign ~= '' then
        local holder = MySQL.single.await('SELECT name FROM ems_mdt_profiles WHERE active = 1 AND callsign = ? AND id <> ? LIMIT 1',
            { callsign, staff.id })
        if holder then MDT.fail(('%s already uses %s. Choose another callsign.'):format(holder.name, callsign)) end
    end

    MySQL.update.await("UPDATE ems_mdt_profiles SET callsign = NULLIF(?, '') WHERE id = ?", { callsign, staff.id })
    local online = MDT.byId[staff.id]
    if online then
        online.callsign = callsign ~= '' and callsign or nil
        MDT.push(online, 'me')
        MDT.pushAll('units')
    end
    MDT.log(ctx.profile, 'Changed a callsign', staff.id, callsign ~= '' and callsign or 'Removed')
end)

MDT.register('roster:grade', { leader = true }, function(ctx, data)
    local staff = MDT.requireStaff(data.id)
    MDT.requireManage(ctx, staff)
    local grade = MDT.int(data.grade, 'Grade', 0, 1000)
    MDT.pick(grade, 'Grade', MDT.grades(), 'grade')
    if grade >= ctx.profile.grade then MDT.fail('You can only assign grades below your own.') end
    if grade == staff.grade then MDT.fail(('%s already has this grade.'):format(staff.name)) end

    -- setGrade changes the online profile in place, so remember the old grade first.
    local before = staff.grade
    MDT.setGrade(staff, grade)

    local change = ('%s to %s'):format(MDT.gradeLabel(before), MDT.gradeLabel(grade))
    MDT.notify(staff.id, {
        kind = 'promotion', page = 'dashboard',
        title = ('Your rank is now %s'):format(MDT.gradeLabel(grade)),
        body = ('Changed by %s.'):format(ctx.profile.name),
    })
    MDT.log(ctx.profile, grade > before and 'Raised a grade' or 'Lowered a grade', staff.id, change)
    MDT.pushAll('units')
end)
