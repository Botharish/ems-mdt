-- Dashboard: own standing, live service, today's tasks and patient ratings.

local RATING_DAYS = 30

local function liveService()
    local counts, onDuty, openCalls, uncovered = {}, 0, 0, 0
    for _, profile in pairs(MDT.byId) do
        local code = profile.status or 'none'
        counts[code] = (counts[code] or 0) + 1
        onDuty = onDuty + 1
    end
    for _, call in pairs(MDT.calls) do
        openCalls = openCalls + 1
        if #call.responders == 0 then uncovered = uncovered + 1 end
    end

    local statuses = {}
    for index, status in ipairs(Config.Statuses) do
        statuses[index] = { code = status.code, label = status.label, tag = status.tag, tone = status.tone, count = counts[status.code] or 0 }
    end
    statuses[#statuses + 1] = { code = 'none', label = 'No status', tag = '', tone = 'grey', count = counts.none or 0 }
    return { updatedAt = MDT.now(), onDuty = onDuty, openCalls = openCalls, uncovered = uncovered, statuses = statuses }
end

local function patientRatings(profileId)
    local counts, total, sum = { 0, 0, 0, 0, 0 }, 0, 0 -- counts: five stars first
    for _, row in ipairs(MySQL.query.await([[SELECT stars, COUNT(*) AS amount FROM ems_mdt_ratings
        WHERE profile_id = ? AND created_at >= ? GROUP BY stars]], { profileId, MDT.now() - RATING_DAYS * 86400 })) do
        local amount = tonumber(row.amount) or 0
        counts[6 - row.stars] = amount
        total = total + amount
        sum = sum + row.stars * amount
    end
    return { average = total > 0 and math.floor(sum / total * 10 + 0.5) / 10 or 0, total = total, days = RATING_DAYS, counts = counts }
end

MDT.register('dashboard:live', liveService)

MDT.register('dashboard:get', function(ctx)
    local missions = MDT.missionState(ctx.profile)
    return {
        missionCompletion = missions.completion,
        missionsDone = missions.done,
        missionsTotal = missions.total,
        exam = MDT.openExam(ctx.profile.id),
        week = MDT.weekCounts(ctx.profile.id),
        tasks = missions.tasks,
        ratings = patientRatings(ctx.profile.id),
        live = liveService(),
    }
end)
