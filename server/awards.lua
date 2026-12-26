-- Awards and the monthly leaderboard.

-- Database rows from ems_mdt_awards -> what the UI shows.
function MDT.awardRows(rows)
    local ids = {}
    for _, row in ipairs(rows) do
        ids[#ids + 1] = row.profile_id
        ids[#ids + 1] = row.given_by
    end
    local people = MDT.staffMap(ids)

    local list = {}
    for _, row in ipairs(rows) do
        list[#list + 1] = {
            id = row.id,
            type = row.type,
            citation = row.citation,
            staff = people[row.profile_id],
            givenBy = people[row.given_by],
            createdAt = row.created_at,
        }
    end
    return list
end

local function leaderboard()
    local rows = MySQL.query.await([[SELECT a.profile_id,
            SUM(IF(a.metric = 'calls_completed', a.amount, 0)) AS calls,
            SUM(IF(a.metric = 'reports_filed', a.amount, 0)) AS reports
        FROM ems_mdt_activity a
        JOIN ems_mdt_profiles p ON p.id = a.profile_id AND p.active = 1
        WHERE a.day >= ? AND a.metric IN ('calls_completed', 'reports_filed')
        GROUP BY a.profile_id
        ORDER BY calls DESC, reports DESC
        LIMIT 10]], { os.date('%Y-%m-01') })

    local ids = {}
    for _, row in ipairs(rows) do ids[#ids + 1] = row.profile_id end
    local people = MDT.staffMap(ids)

    local list = {}
    for _, row in ipairs(rows) do
        list[#list + 1] = {
            staff = people[row.profile_id],
            calls = tonumber(row.calls) or 0,
            reports = tonumber(row.reports) or 0,
        }
    end
    return list
end

MDT.register('awards:list', function(ctx)
    return {
        mine = MDT.awardRows(MySQL.query.await(
            'SELECT * FROM ems_mdt_awards WHERE profile_id = ? ORDER BY id DESC LIMIT 100', { ctx.profile.id })),
        recent = MDT.awardRows(MySQL.query.await('SELECT * FROM ems_mdt_awards ORDER BY id DESC LIMIT 30')),
        leaderboard = leaderboard(),
    }
end)

MDT.register('awards:give', { leader = true }, function(ctx, data)
    local staff = MDT.requireStaff(data.staffId)
    if staff.id == ctx.profile.id then
        MDT.fail('You cannot give yourself an award. Ask another member of leadership.')
    end
    local award = MDT.pick(data.type, 'Award', Config.AwardTypes, 'code')
    local citation = MDT.str(data.citation, 'Citation', 500)

    MySQL.insert.await('INSERT INTO ems_mdt_awards (profile_id, type, citation, given_by, created_at) VALUES (?, ?, ?, ?, ?)',
        { staff.id, award.code, citation, ctx.profile.id, MDT.now() })
    MDT.notify(staff.id, {
        kind = 'award', page = 'awards',
        title = ('You received an award: %s'):format(award.label),
        body = ('From %s: %s'):format(ctx.profile.name, citation),
    })
    MDT.log(ctx.profile, 'Gave an award', staff.id, award.label)
end)
