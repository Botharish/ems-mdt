-- Active Units: who is on duty, their status and the unit they ride with.
-- Units exist only in memory. Membership is profile.unit_id, so it cannot get out of step.

MDT.units = {} -- [id] = { id, callsign, vehicle }

local lastUnitId = 0

local function staffStatus(profile)
    local entry = MDT.staffRef(profile)
    local call = MDT.callOf(profile.id)
    entry.status = profile.status
    entry.statusSince = profile.status_since
    entry.unitId = profile.unit_id
    entry.callId = call and call.id
    entry.callTitle = call and call.title
    return entry
end

local function byRank(a, b)
    if a.grade ~= b.grade then return a.grade > b.grade end
    return a.id < b.id
end

-- Units nobody is in any more are removed.
local function removeIfEmpty(unitId)
    if not unitId then return end
    for _, profile in pairs(MDT.byId) do
        if profile.unit_id == unitId then return end
    end
    MDT.units[unitId] = nil
end

-- unitId = nil leaves the current unit.
local function moveTo(profile, unitId)
    local previous = profile.unit_id
    profile.unit_id = unitId
    removeIfEmpty(previous)
    MDT.push(profile, 'me')
    MDT.pushAll('units')
end

MDT.register('units:list', function()
    local members, solo, units = {}, {}, {}
    for _, profile in pairs(MDT.byId) do
        local list = solo
        if profile.unit_id then
            members[profile.unit_id] = members[profile.unit_id] or {}
            list = members[profile.unit_id]
        end
        list[#list + 1] = staffStatus(profile)
    end
    for id, unit in pairs(MDT.units) do
        local list = members[id] or {}
        table.sort(list, byRank)
        units[#units + 1] = { id = id, callsign = unit.callsign, vehicle = unit.vehicle, members = list }
    end
    table.sort(units, function(a, b) return a.id < b.id end)
    table.sort(solo, byRank)
    return { units = units, solo = solo }
end)

MDT.register('units:status', function(ctx, data)
    local code = data.code
    if code ~= nil then code = MDT.pick(code, 'Status', Config.Statuses, 'code').code end
    ctx.profile.status = code
    ctx.profile.status_since = MDT.now()
    MDT.push(ctx.profile, 'me')
    MDT.pushAll('units')
end)

MDT.register('units:create', function(ctx, data)
    local callsign = MDT.str(data.callsign, 'Callsign', 16)
    local vehicle = MDT.str(data.vehicle, 'Vehicle', 40, true)
    for _, unit in pairs(MDT.units) do
        if unit.callsign:lower() == callsign:lower() then MDT.fail('Another unit already uses that callsign.') end
    end
    lastUnitId = lastUnitId + 1
    MDT.units[lastUnitId] = { id = lastUnitId, callsign = callsign, vehicle = vehicle }
    moveTo(ctx.profile, lastUnitId)
    return { id = lastUnitId }
end)

MDT.register('units:join', function(ctx, data)
    local unit = MDT.units[MDT.id(data.id)] or MDT.fail('That unit no longer exists.')
    if ctx.profile.unit_id == unit.id then MDT.fail('You are already in this unit.') end
    moveTo(ctx.profile, unit.id)
end)

MDT.register('units:leave', function(ctx)
    if not ctx.profile.unit_id then MDT.fail('You are not in a unit.') end
    moveTo(ctx.profile, nil)
end)

-- core.lua has already removed the profile and pushes 'units' after this.
MDT.leaveHooks[#MDT.leaveHooks + 1] = function(profile)
    removeIfEmpty(profile.unit_id)
end
