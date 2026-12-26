-- Active Dispatch and My Assignments, plus the events that create calls and count revives.
-- Live calls are kept in memory. A call is written to the database when it closes.

local ESX = MDT.ESX

-- [id] = { id, code, title, description, priority, location, coords, caller, createdAt,
--          createdBy = profile id, patient = player source, responders = { { id = profile id, state } } }
MDT.calls = {}

local MAX_OWN_CALLS = 5   -- live calls one medic can have open by hand
local REVIVE_RANGE = 15.0 -- metres between medic and patient for a revive to count

local patientCalls = {}   -- [source] = call id, or true while the call is being created

-- ───────────────────────── Helpers ─────────────────────────

-- Shortens text from outside the tablet so it always fits its column.
local function clip(value, max)
    value = type(value) == 'string' and value:match('^%s*(.-)%s*$') or ''
    if not utf8.len(value) then value = value:gsub('[\128-\255]', '') end
    local cut = utf8.offset(value, max + 1)
    return cut and value:sub(1, cut - 1) or value
end

local function plainCoords(coords)
    return coords and { x = coords.x + 0.0, y = coords.y + 0.0, z = coords.z + 0.0 } or nil
end

local function positionOf(src)
    local ped = GetPlayerPed(src)
    return ped ~= 0 and plainCoords(GetEntityCoords(ped)) or nil
end

-- Street names only exist on the client. Waits at most 3 seconds for the answer.
local function streetAt(src, coords)
    local street
    CreateThread(function()
        local ok, answer = pcall(lib.callback.await, 'ems_mdt:street', src, coords)
        street = ok and type(answer) == 'string' and answer or ''
    end)
    local deadline = GetGameTimer() + 3000
    while not street and GetGameTimer() < deadline do Wait(50) end
    street = clip(street, 120)
    return street ~= '' and street or 'Unknown location'
end

local function findResponder(call, profileId)
    for index, responder in ipairs(call.responders) do
        if responder.id == profileId then return responder, index end
    end
end

local function requireCall(value)
    return MDT.calls[MDT.id(value)] or MDT.fail('That call is already closed.')
end

local function pushCalls()
    MDT.pushAll('dispatch')
    MDT.pushAll('units') -- units show which call each medic is on
end

local function callView(call)
    local responders = {}
    for _, responder in ipairs(call.responders) do
        local staff = MDT.byId[responder.id]
        if staff then responders[#responders + 1] = { staff = MDT.staffRef(staff), state = responder.state } end
    end
    return {
        id = call.id, code = call.code, title = call.title, description = call.description,
        priority = call.priority, location = call.location, coords = call.coords, caller = call.caller,
        createdAt = call.createdAt, createdBy = call.createdBy,
        status = #responders > 0 and 'assigned' or 'open', responders = responders,
    }
end

-- Critical first, then oldest. profileId limits the list to that medic's calls.
local function liveCalls(profileId)
    local list = {}
    for _, call in pairs(MDT.calls) do
        if not profileId or findResponder(call, profileId) then list[#list + 1] = callView(call) end
    end
    table.sort(list, function(a, b)
        if a.priority ~= b.priority then return a.priority < b.priority end
        return a.id < b.id
    end)
    return list
end

-- The first live call a medic is on, or nil. Used by units.lua.
function MDT.callOf(profileId)
    local first
    for _, call in pairs(MDT.calls) do
        if findResponder(call, profileId) and (not first or call.id < first.id) then first = call end
    end
    return first
end

function MDT.isResponder(callId, profileId)
    local call = MDT.calls[callId]
    return call ~= nil and findResponder(call, profileId) ~= nil
end

-- ───────────────────────── Creating and closing ─────────────────────────

-- Continues the numbering after a restart. Reports can point at calls that never closed, so they count too.
local lastCallId
local function newCallId()
    if not lastCallId then
        local row = MySQL.single.await([[SELECT (SELECT MAX(id) FROM ems_mdt_calls) AS calls,
            (SELECT MAX(call_id) FROM ems_mdt_reports) AS reports]])
        lastCallId = lastCallId or math.max(tonumber(row.calls) or 0, tonumber(row.reports) or 0)
    end
    lastCallId = lastCallId + 1
    return lastCallId
end

-- Text must already be checked or clipped. Returns nil if the patient left in the meantime.
local function createCall(data)
    local id = newCallId()
    if data.patient and not patientCalls[data.patient] then return nil end

    local call = {
        id = id, code = data.code, title = data.title, description = data.description, priority = data.priority,
        location = data.location, coords = data.coords, caller = data.caller, createdAt = MDT.now(),
        createdBy = data.createdBy, patient = data.patient, responders = {},
    }
    MDT.calls[id] = call
    if call.patient then patientCalls[call.patient] = id end
    pushCalls()

    local ids = {}
    for profileId in pairs(MDT.byId) do
        if profileId ~= call.createdBy then ids[#ids + 1] = profileId end
    end
    CreateThread(function()
        MDT.notify(ids, {
            kind = 'dispatch', page = 'dispatch', body = call.location,
            title = call.code ~= '' and ('%s: %s'):format(call.code, call.title) or call.title,
        })
    end)
    return call
end

-- closer = profile, or nil when the call closes by itself.
local function closeCall(call, outcome, note, closer)
    -- Taken off the live list first, so nobody can change or close it while the database works.
    MDT.calls[call.id] = nil
    if call.patient then patientCalls[call.patient] = nil end
    pushCalls()

    local rewarded = {}
    local queries = { {
        query = [[INSERT INTO ems_mdt_calls (id, code, title, description, priority, location, caller, outcome, note, created_by, closed_by, created_at, closed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)]],
        values = { call.id, call.code, call.title, call.description, call.priority, call.location, call.caller,
            outcome.code, note, call.createdBy, closer and closer.id, call.createdAt, MDT.now() },
    } }
    for _, responder in ipairs(call.responders) do
        -- A call the medic opened themselves does not count for their missions.
        local counts = outcome.rewarded and responder.id ~= call.createdBy
        if counts then rewarded[#rewarded + 1] = responder.id end
        queries[#queries + 1] = {
            query = 'INSERT INTO ems_mdt_call_responders (call_id, profile_id, rewarded) VALUES (?, ?, ?)',
            values = { call.id, responder.id, counts and 1 or 0 },
        }
    end
    if not MySQL.transaction.await(queries) then
        print(('^1[ems_mdt] Call %d could not be saved to the history.^7'):format(call.id))
        return
    end
    MDT.pushAll('dispatch') -- the history changed

    for _, profileId in ipairs(rewarded) do
        MDT.track(profileId, 'calls_completed', 1)
    end
end

-- Forgets a patient who got up or left. A call nobody answered closes with them.
local function releasePatient(src)
    local call = MDT.calls[patientCalls[src]]
    patientCalls[src] = nil
    if not call then return end
    call.patient = nil
    if #call.responders == 0 then
        closeCall(call, MDT.find(Config.CallOutcomes, 'code', 'cancelled') or { code = 'cancelled' },
            'The patient recovered or left before anyone responded.')
    end
end

-- ───────────────────────── History ─────────────────────────

-- authorId adds reportFiled: whether that medic filed a report for the call.
local function closedCalls(rows, authorId)
    if #rows == 0 then return {} end
    local callIds, staffIds, responders, filed = {}, {}, {}, {}
    for _, row in ipairs(rows) do
        callIds[#callIds + 1] = row.id
        staffIds[#staffIds + 1] = row.closed_by
        responders[row.id] = {}
    end
    for _, row in ipairs(MySQL.query.await('SELECT call_id, profile_id FROM ems_mdt_call_responders WHERE call_id IN (?)', { callIds })) do
        table.insert(responders[row.call_id], row.profile_id)
        staffIds[#staffIds + 1] = row.profile_id
    end
    if authorId then
        for _, row in ipairs(MySQL.query.await('SELECT call_id FROM ems_mdt_reports WHERE author_id = ? AND call_id IN (?)', { authorId, callIds })) do
            filed[row.call_id] = true
        end
    end

    local staff = MDT.staffMap(staffIds)
    local list = {}
    for index, row in ipairs(rows) do
        local people = {}
        for _, id in ipairs(responders[row.id]) do people[#people + 1] = staff[id] end
        local entry = {
            id = row.id, code = row.code, title = row.title, priority = row.priority, location = row.location,
            caller = row.caller, outcome = row.outcome, note = row.note, createdAt = row.created_at,
            closedAt = row.closed_at, closedBy = row.closed_by and staff[row.closed_by] or nil, responders = people,
        }
        if authorId then entry.reportFiled = filed[row.id] or false end
        list[index] = entry
    end
    return list
end

-- ───────────────────────── Requests ─────────────────────────

MDT.register('dispatch:list', function()
    return { calls = liveCalls() }
end)

MDT.register('dispatch:history', function()
    return closedCalls(MySQL.query.await('SELECT * FROM ems_mdt_calls ORDER BY closed_at DESC, id DESC LIMIT 50'))
end)

MDT.register('dispatch:create', function(ctx, data)
    local call = {
        title = MDT.str(data.title, 'Title', 80),
        code = MDT.str(data.code, 'Code', 16, true),
        description = MDT.str(data.description, 'Description', 500, true),
        priority = MDT.pick(tonumber(data.priority), 'Priority', Config.Priorities, 'value').value,
        location = MDT.str(data.location, 'Location', 120, true),
        caller = ctx.profile.name,
        createdBy = ctx.profile.id,
    }
    local own = 0
    for _, live in pairs(MDT.calls) do
        if live.createdBy == ctx.profile.id then own = own + 1 end
    end
    if own >= MAX_OWN_CALLS then MDT.fail(('You already have %d open calls. Close one first.'):format(own)) end

    if data.here == true then
        call.coords = positionOf(ctx.src)
        if call.location == '' then
            call.location = call.coords and streetAt(ctx.src, call.coords) or 'Unknown location'
        end
    elseif call.location == '' then
        MDT.fail('Enter a location or use your current position.')
    end
    return { id = createCall(call).id }
end)

MDT.register('dispatch:attach', function(ctx, data)
    local call = requireCall(data.id)
    if findResponder(call, ctx.profile.id) then MDT.fail('You are already on this call.') end
    call.responders[#call.responders + 1] = { id = ctx.profile.id, state = 'assigned' }
    pushCalls()
end)

MDT.register('dispatch:detach', function(ctx, data)
    local call = requireCall(data.id)
    local _, index = findResponder(call, ctx.profile.id)
    if not index then MDT.fail('You are not on this call.') end
    table.remove(call.responders, index)
    pushCalls()
end)

MDT.register('dispatch:state', function(ctx, data)
    local call = requireCall(data.id)
    local responder = findResponder(call, ctx.profile.id)
    if not responder then MDT.fail('You are not on this call.') end
    responder.state = MDT.pick(data.state, 'State', Config.CallStates, 'code').code
    MDT.pushAll('dispatch')
end)

MDT.register('dispatch:close', function(ctx, data)
    local call = requireCall(data.id)
    if not ctx.profile.leader and not findResponder(call, ctx.profile.id) then
        MDT.fail('Only a responder or leadership can close this call.')
    end
    local outcome = MDT.pick(data.outcome, 'Outcome', Config.CallOutcomes, 'code')
    closeCall(call, outcome, MDT.str(data.note, 'Note', 500, true), ctx.profile)
end)

MDT.register('dispatch:assign', { leader = true }, function(ctx, data)
    local staff = MDT.requireStaff(data.staffId)
    if not MDT.byId[staff.id] then MDT.fail(('%s is not on duty.'):format(staff.name)) end
    local call = requireCall(data.id)
    if findResponder(call, staff.id) then MDT.fail(('%s is already on this call.'):format(staff.name)) end
    call.responders[#call.responders + 1] = { id = staff.id, state = 'assigned' }
    pushCalls()

    if staff.id ~= ctx.profile.id then
        MDT.notify(staff.id, {
            kind = 'dispatch', page = 'assignments', body = call.location,
            title = ('You were assigned to: %s'):format(call.title),
        })
    end
    MDT.log(ctx.profile, 'Assigned a call', staff.id, ('Call %d: %s'):format(call.id, call.title))
end)

-- Calls completed and reports filed in the last 7 days.
function MDT.weekCounts(profileId)
    local week = { calls = 0, reports = 0 }
    for _, row in ipairs(MySQL.query.await([[SELECT metric, SUM(amount) AS amount FROM ems_mdt_activity
        WHERE profile_id = ? AND day >= ? AND metric IN ('calls_completed', 'reports_filed') GROUP BY metric]], { profileId, MDT.today(-6) })) do
        week[row.metric == 'calls_completed' and 'calls' or 'reports'] = tonumber(row.amount) or 0
    end
    return week
end

MDT.register('assignments:mine', function(ctx)
    local id = ctx.profile.id
    local history = closedCalls(MySQL.query.await([[SELECT c.* FROM ems_mdt_calls c
        JOIN ems_mdt_call_responders r ON r.call_id = c.id
        WHERE r.profile_id = ? ORDER BY c.closed_at DESC, c.id DESC LIMIT 30]], { id }), id)
    return { active = liveCalls(id), history = history, week = MDT.weekCounts(id) }
end)

-- A medic who goes off duty or disconnects leaves their calls.
MDT.leaveHooks[#MDT.leaveHooks + 1] = function(profile)
    local changed = false
    for _, call in pairs(MDT.calls) do
        local _, index = findResponder(call, profile.id)
        if index then
            table.remove(call.responders, index)
            changed = true
        end
    end
    if changed then MDT.pushAll('dispatch') end
end

-- ───────────────────────── Calls from outside the tablet ─────────────────────────

-- exports.ems_mdt:CreateCall({ title, code?, description?, priority?, location?, coords?, caller? }) -> call id
exports('CreateCall', function(data)
    if not MDT.ready or type(data) ~= 'table' then return nil end
    local title = clip(data.title, 80)
    local location = clip(data.location, 120)
    local priority = MDT.find(Config.Priorities, 'value', tonumber(data.priority))
    local call = createCall({
        title = title ~= '' and title or 'Medical call',
        code = clip(data.code, 16),
        description = clip(data.description, 500),
        priority = priority and priority.value or 2,
        location = location ~= '' and location or 'Unknown location',
        coords = plainCoords(data.coords),
        caller = clip(data.caller, 80),
    })
    return call.id
end)

RegisterNetEvent('esx_ambulancejob:onPlayerDistress', function()
    local src = source
    if not MDT.ready or patientCalls[src] or not Player(src).state.isDead then return end
    local xPlayer = ESX.GetPlayerFromId(src)
    if not xPlayer then return end

    patientCalls[src] = true -- holds the place while the street name loads
    local coords = positionOf(src)
    local location = coords and streetAt(src, coords) or 'Unknown location'
    if not patientCalls[src] then return end -- got up or left meanwhile
    createCall({
        title = 'Unconscious person', code = '10-52', priority = 1, location = location, coords = coords,
        description = 'The patient sent a distress signal.', caller = clip(xPlayer.getName(), 80), patient = src,
    })
end)

local lastPublicCall = {} -- [source] = unix time

RegisterNetEvent('ems_mdt:publicCall', function(message)
    local src = source
    local xPlayer = ESX.GetPlayerFromId(src)
    if not Config.PublicCallCommand or not MDT.ready or not xPlayer then return end

    message = clip(message, 500)
    if message == '' then return xPlayer.showNotification('Say what happened, so EMS knows what to bring.') end
    local wait = (lastPublicCall[src] or 0) + Config.PublicCallCooldown - MDT.now()
    if wait > 0 then return xPlayer.showNotification(('You can call EMS again in %d seconds.'):format(wait)) end
    lastPublicCall[src] = MDT.now()

    local coords = positionOf(src)
    local location = coords and streetAt(src, coords) or 'Unknown location'
    local medic = MDT.bySource[src]
    createCall({
        title = 'Call for help', code = '10-52', priority = 2, location = location, coords = coords,
        description = message, caller = clip(xPlayer.getName(), 80), createdBy = medic and medic.id,
    })
    xPlayer.showNotification(next(MDT.bySource) and 'EMS has received your call.'
        or 'No medics are on duty. Your call stays open until one arrives.')
end)

-- ───────────────────────── Revives and patient ratings ─────────────────────────

local downed = {} -- [source] = true while a player is unconscious

CreateThread(function() -- players who were already down when the resource started
    for _, id in ipairs(GetPlayers()) do
        if Player(id).state.isDead then downed[tonumber(id)] = true end
    end
end)

local function askForRating(patientSrc, medicId, medicName)
    local patient = ESX.GetPlayerFromId(patientSrc)
    local identifier = patient and patient.getIdentifier()
    if not identifier then return end

    Wait(5000) -- let the patient get up first
    patient = ESX.GetPlayerFromId(patientSrc)
    if not patient or patient.getIdentifier() ~= identifier then return end
    local ok, answer = pcall(lib.callback.await, 'ems_mdt:rate', patientSrc, medicName)
    local stars = ok and type(answer) == 'table' and math.tointeger(tonumber(answer.stars))
    if not stars or stars < 1 or stars > 5 then return end

    local comment = clip(answer.comment, 255)
    MySQL.insert.await('INSERT INTO ems_mdt_ratings (profile_id, stars, comment, created_at) VALUES (?, ?, ?, ?)',
        { medicId, stars, comment, MDT.now() })
    MDT.track(medicId, 'ratings', 1)
    MDT.notify(medicId, {
        kind = 'notice', page = 'dashboard', body = comment,
        title = ('A patient rated you %d out of 5'):format(stars),
    })
    MDT.push(MDT.byId[medicId], 'me')
end

RegisterNetEvent('esx:onPlayerDeath', function()
    downed[source] = true
end)

RegisterNetEvent('esx_ambulancejob:revive', function(patientSrc)
    local medicSrc = source
    local medic = MDT.bySource[medicSrc]
    patientSrc = tonumber(patientSrc)
    -- Only a medic on duty, for someone else who is really down, from close by.
    if not medic or not patientSrc or patientSrc == medicSrc or not downed[patientSrc] then return end
    local from, to = GetPlayerPed(medicSrc), GetPlayerPed(patientSrc)
    if from == 0 or to == 0 or #(GetEntityCoords(from) - GetEntityCoords(to)) > REVIVE_RANGE then return end

    downed[patientSrc] = nil -- cleared before any waiting, so one death counts once
    local medicId, medicName = medic.id, medic.name
    if Config.RatingPrompt then
        CreateThread(function() askForRating(patientSrc, medicId, medicName) end)
    end
    MDT.track(medicId, 'revives', 1)
end)

RegisterNetEvent('esx:onPlayerSpawn', function()
    local src = source
    downed[src] = nil
    releasePatient(src)
end)

AddEventHandler('playerDropped', function()
    local src = source
    downed[src] = nil
    lastPublicCall[src] = nil
    releasePatient(src)
end)
