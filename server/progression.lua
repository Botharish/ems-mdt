-- Manage Progression: how far each medic is, and the list of tasks and missions.

MDT.register('progress:staff', { leader = true }, function()
    MDT.syncStaff()

    -- Missions finished at each medic's current rank, in one query for everyone.
    local missionTotal = 0
    for _, mission in pairs(MDT.missions) do
        if mission.enabled and mission.kind == 'mission' then missionTotal = missionTotal + 1 end
    end
    local done, month = {}, {}
    for _, row in ipairs(MySQL.query.await([[SELECT l.profile_id, l.mission_key FROM ems_mdt_mission_log l
        JOIN ems_mdt_profiles p ON p.id = l.profile_id AND l.period = CONCAT('g', p.grade) WHERE p.active = 1]])) do
        local mission = MDT.missions[row.mission_key]
        if mission and mission.enabled and mission.kind == 'mission' then
            done[row.profile_id] = (done[row.profile_id] or 0) + 1
        end
    end
    for _, row in ipairs(MySQL.query.await([[SELECT profile_id,
            SUM(IF(metric = 'calls_completed', amount, 0)) AS calls,
            SUM(IF(metric = 'reports_filed', amount, 0)) AS reports
        FROM ems_mdt_activity WHERE day >= ? AND metric IN ('calls_completed', 'reports_filed')
        GROUP BY profile_id]], { os.date('%Y-%m-01') })) do
        month[row.profile_id] = row
    end

    local list = {}
    for _, row in ipairs(MySQL.query.await('SELECT * FROM ems_mdt_profiles WHERE active = 1 ORDER BY grade DESC, name ASC')) do
        local finished, counts = done[row.id] or 0, month[row.id] or {}
        list[#list + 1] = {
            staff = MDT.staffRef(MDT.byId[row.id] or row),
            missionCompletion = missionTotal > 0 and math.floor(finished / missionTotal * 100 + 0.5) or 0,
            missionsDone = finished,
            missionsTotal = missionTotal,
            calls = tonumber(counts.calls) or 0,
            reports = tonumber(counts.reports) or 0,
        }
    end
    return list
end)

-- ───────────────────────── Tasks and missions ─────────────────────────

MDT.register('progress:missions', { leader = true }, function()
    local list = {}
    for key, mission in pairs(MDT.missions) do
        list[#list + 1] = {
            key = key, kind = mission.kind, label = mission.label, description = mission.description, metric = mission.metric,
            target = mission.target, enabled = mission.enabled,
        }
    end
    table.sort(list, function(a, b)
        if a.kind ~= b.kind then return a.kind == 'task' end
        if a.label ~= b.label then return a.label < b.label end
        return a.key < b.key
    end)
    return list
end)

local function newKey(kind)
    local key
    repeat key = ('%s_%d_%d'):format(kind, MDT.now(), math.random(1000, 9999)) until not MDT.missions[key]
    return key
end

MDT.register('progress:saveMission', { leader = true }, function(ctx, data)
    local key = data.key
    if key ~= nil and not (type(key) == 'string' and MDT.missions[key]) then MDT.fail('This task or mission no longer exists.') end
    local kind = data.kind
    if kind ~= 'task' and kind ~= 'mission' then MDT.fail('Choose daily task or mission.') end
    local label = MDT.str(data.label, 'The name', 80)
    local description = MDT.str(data.description, 'The description', 255, true)
    local metric = MDT.pick(data.metric, 'The goal', Config.Metrics, 'key').key
    local target = MDT.int(data.target, 'The target', 1, 100000)

    if key then
        MySQL.update.await([[UPDATE ems_mdt_missions SET kind = ?, label = ?, description = ?, metric = ?, target = ?
            WHERE mission_key = ?]], { kind, label, description, metric, target, key })
    else
        key = newKey(kind)
        MySQL.query.await([[INSERT INTO ems_mdt_missions (mission_key, kind, label, description, metric, target)
            VALUES (?, ?, ?, ?, ?, ?)]], { key, kind, label, description, metric, target })
    end
    MDT.reloadMissions()
    MDT.log(ctx.profile, data.key and 'Changed a task or mission' or 'Added a task or mission', nil, label)
    MDT.pushAll('promotion')
    return { key = key }
end)

MDT.register('progress:toggleMission', { leader = true }, function(ctx, data)
    local mission = type(data.key) == 'string' and MDT.missions[data.key]
    if not mission then MDT.fail('This task or mission no longer exists.') end
    local enabled = data.enabled == true
    MySQL.update.await('UPDATE ems_mdt_missions SET enabled = ? WHERE mission_key = ?', { enabled and 1 or 0, data.key })
    MDT.reloadMissions()
    MDT.log(ctx.profile, enabled and 'Turned on a task or mission' or 'Turned off a task or mission', nil, mission.label)
    MDT.pushAll('promotion')
end)
