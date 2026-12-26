-- Opens the tablet, passes messages between the UI and the server, and asks patients for a rating.

local ESX = exports['es_extended']:getSharedObject()

local ANIM_DICT = 'amb@code_human_in_bus_passenger_idles@female@tablet@base'
local ANIM_NAME = 'base'
local PROP = `prop_cs_tablet`
local LEFT_HAND = 60309

local isOpen = false
local tablet -- prop entity while the tablet is in hand

local function notify(message, kind)
    lib.notify({ title = Config.Department.name, description = message, type = kind or 'inform' })
end

-- ───────────────────────── Prop and animation ─────────────────────────

local function putAway()
    StopAnimTask(PlayerPedId(), ANIM_DICT, ANIM_NAME, 3.0)
    if tablet then
        if DoesEntityExist(tablet) then DeleteEntity(tablet) end
        tablet = nil
    end
end

local function takeOut()
    if IsPedInAnyVehicle(PlayerPedId(), false) then return end
    lib.requestAnimDict(ANIM_DICT)
    lib.requestModel(PROP)

    -- The tablet may have been closed again while the files were loading.
    if isOpen and not tablet then
        local ped = PlayerPedId()
        local coords = GetEntityCoords(ped)
        tablet = CreateObject(PROP, coords.x, coords.y, coords.z + 0.2, true, true, false)
        AttachEntityToEntity(tablet, ped, GetPedBoneIndex(ped, LEFT_HAND), 0.03, 0.002, 0.0, 10.0, 160.0, 0.0,
            true, true, false, true, 1, true)
        TaskPlayAnim(ped, ANIM_DICT, ANIM_NAME, 3.0, 3.0, -1, 49, 0.0, false, false, false)
    end
    SetModelAsNoLongerNeeded(PROP)
    RemoveAnimDict(ANIM_DICT)
end

-- ───────────────────────── Open and close ─────────────────────────

local function closeTablet()
    if not isOpen then return end
    isOpen = false
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'close' })
    putAway()

    -- Escape closes the tablet, so stop the same key press from opening the pause menu.
    CreateThread(function()
        local stopAt = GetGameTimer() + 400
        while GetGameTimer() < stopAt do
            DisableControlAction(0, 200, true)
            Wait(0)
        end
    end)
end

local function openTablet()
    if isOpen or IsNuiFocused() or IsPauseMenuActive() then return end
    local job = (ESX.GetPlayerData() or {}).job
    if not job or job.name ~= Config.Job then return notify('Only EMS can use this tablet.', 'error') end
    if job.onDuty == false then return notify('Go on duty before you open the tablet.', 'error') end
    if LocalPlayer.state.isDead then return notify('You cannot use the tablet right now.', 'error') end

    isOpen = true
    SetNuiFocus(true, true)
    SendNUIMessage({ action = 'open' })
    takeOut()
end

RegisterCommand(Config.Command, function()
    if isOpen then closeTablet() else openTablet() end
end, false)
RegisterKeyMapping(Config.Command, 'Open the EMS tablet', 'keyboard', Config.Key)
TriggerEvent('chat:addSuggestion', '/' .. Config.Command, 'Open the EMS tablet')

RegisterNetEvent('ems_mdt:close', closeTablet)
AddEventHandler('esx:onPlayerDeath', closeTablet)
RegisterNetEvent('esx:onPlayerLogout', closeTablet)
RegisterNetEvent('esx:setJob', function(job)
    if job.name ~= Config.Job or job.onDuty == false then closeTablet() end
end)

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    if isOpen then SetNuiFocus(false, false) end
    putAway()
end)

-- ───────────────────────── UI requests ─────────────────────────

RegisterNUICallback('api', function(body, cb)
    local ok, answer = pcall(lib.callback.await, 'ems_mdt:api', false, body.name, body.data)
    if not ok or type(answer) ~= 'table' then
        answer = { ok = false, error = 'The server did not answer. Try again.' }
    end
    cb(answer)
end)

RegisterNUICallback('close', function(_, cb)
    cb({ ok = true })
    closeTablet()
end)

RegisterNUICallback('waypoint', function(body, cb)
    local x, y = tonumber(body.x), tonumber(body.y)
    if x and y then
        SetNewWaypoint(x + 0.0, y + 0.0)
        notify('Route set on your map.', 'success')
    end
    cb({ ok = x ~= nil and y ~= nil })
end)

-- ───────────────────────── Server messages ─────────────────────────

RegisterNetEvent('ems_mdt:push', function(topic, data)
    if isOpen then
        SendNUIMessage({ action = 'push', topic = topic, data = data })
    elseif topic == 'notifications' and type(data) == 'table' and data.title then
        lib.notify({ title = data.title, description = data.body ~= '' and data.body or nil, type = 'inform', duration = 6000 })
    end
end)

lib.callback.register('ems_mdt:street', function(coords)
    local street, crossing = GetStreetNameAtCoord(coords.x, coords.y, coords.z)
    local name = GetStreetNameFromHashKey(street)
    if crossing ~= 0 then name = ('%s and %s'):format(name, GetStreetNameFromHashKey(crossing)) end
    local zone = GetLabelText(GetNameOfZone(coords.x, coords.y, coords.z))
    if name == '' then return zone end
    if zone == '' or zone == 'NULL' then return name end
    return ('%s, %s'):format(name, zone)
end)

-- Only used when Config.RatingPrompt is on.
lib.callback.register('ems_mdt:rate', function(medicName)
    Wait(4000) -- let the revive screen effects finish first
    local input = lib.inputDialog(('Rate your care from %s'):format(medicName), {
        { type = 'select', label = 'Rating', required = true, default = '5', options = {
            { value = '5', label = '5 stars, excellent' },
            { value = '4', label = '4 stars, good' },
            { value = '3', label = '3 stars, okay' },
            { value = '2', label = '2 stars, poor' },
            { value = '1', label = '1 star, very poor' },
        } },
        { type = 'input', label = 'Comment (optional)', max = 200 },
    })
    local stars = input and tonumber(input[1])
    if not stars then return nil end
    return { stars = stars, comment = input[2] or '' }
end)

-- ───────────────────────── Public ambulance call ─────────────────────────

if Config.PublicCallCommand then
    RegisterCommand(Config.PublicCallCommand, function(_, args)
        local message = table.concat(args, ' ')
        if message == '' then
            return notify(('Say what happened, for example /%s car crash, one person hurt'):format(Config.PublicCallCommand), 'error')
        end
        TriggerServerEvent('ems_mdt:publicCall', message)
    end, false)
    TriggerEvent('chat:addSuggestion', '/' .. Config.PublicCallCommand, 'Call an ambulance to your position', {
        { name = 'message', help = 'What happened?' },
    })
end
