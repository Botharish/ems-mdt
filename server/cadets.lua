-- Training modules and Cadet Operations: sign-offs, evaluations and enrolment.

-- Every configured module with this medic's progress, and how many are passed.
local function moduleList(profileId)
    local rows, signers = {}, {}
    for _, row in ipairs(MySQL.query.await('SELECT * FROM ems_mdt_training WHERE profile_id = ?', { profileId })) do
        rows[row.module_key] = row
        if row.signed_by then signers[#signers + 1] = row.signed_by end
    end
    local people, list, passed = MDT.staffMap(signers), {}, 0
    for _, module in ipairs(Config.TrainingModules) do
        local row = rows[module.key] or {}
        if row.status == 'passed' then passed = passed + 1 end
        list[#list + 1] = {
            key = module.key,
            label = module.label,
            description = module.description,
            steps = module.steps,
            status = row.status or 'not_started',
            score = row.score,
            note = row.note ~= '' and row.note or nil,
            signedBy = row.signed_by and people[row.signed_by] or nil,
            updatedAt = row.updated_at,
        }
    end
    return list, passed
end

local function evaluationRows(rows)
    local ids = {}
    for _, row in ipairs(rows) do
        ids[#ids + 1] = row.profile_id
        ids[#ids + 1] = row.evaluator_id
    end
    local people, list = MDT.staffMap(ids), {}
    for _, row in ipairs(rows) do
        list[#list + 1] = {
            id = row.id,
            staff = people[row.profile_id],
            evaluator = people[row.evaluator_id],
            medical = row.medical,
            driving = row.driving,
            communication = row.communication,
            conduct = row.conduct,
            note = row.note,
            createdAt = row.created_at,
        }
    end
    return list
end

local function requireOther(ctx, value)
    local staff = MDT.requireStaff(value)
    if staff.id == ctx.profile.id then MDT.fail('You cannot do this to your own record.') end
    return staff
end

-- ───────────────────────── Training ─────────────────────────

MDT.register('training:mine', function(ctx)
    local modules, passed = moduleList(ctx.profile.id)
    return { modules = modules, passed = passed, total = #modules }
end)

MDT.register('training:request', function(ctx, data)
    local module = MDT.pick(data.key, 'The training module', Config.TrainingModules, 'key')
    local status = MySQL.scalar.await('SELECT status FROM ems_mdt_training WHERE profile_id = ? AND module_key = ?', { ctx.profile.id, module.key })
    if status == 'passed' then MDT.fail('You already passed this module.') end
    if status == 'requested' then MDT.fail('You already asked for this sign-off.') end
    MySQL.query.await([[INSERT INTO ems_mdt_training (profile_id, module_key, status, updated_at) VALUES (?, ?, 'requested', ?)
        ON DUPLICATE KEY UPDATE status = 'requested', updated_at = VALUES(updated_at)]], { ctx.profile.id, module.key, MDT.now() })
    MDT.notify(MDT.leaderIds(ctx.profile.id), {
        kind = 'training', page = 'supervision', child = 'overview',
        title = ('%s asked for a training sign-off'):format(ctx.profile.name), body = module.label,
    })
    MDT.pushAll('cadets')
end)

-- ───────────────────────── Cadets ─────────────────────────

MDT.register('cadets:list', function()
    local rows = MySQL.query.await('SELECT * FROM ems_mdt_profiles WHERE active = 1 AND is_cadet = 1 ORDER BY name ASC')
    if #rows == 0 then return {} end
    local ids = {}
    for _, row in ipairs(rows) do ids[#ids + 1] = row.id end

    local passed, requested, scores = {}, {}, {}
    for _, row in ipairs(MySQL.query.await('SELECT profile_id, module_key, status FROM ems_mdt_training WHERE profile_id IN (?)', { ids })) do
        local counter = row.status == 'passed' and passed or row.status == 'requested' and requested
        if counter and MDT.find(Config.TrainingModules, 'key', row.module_key) then
            counter[row.profile_id] = (counter[row.profile_id] or 0) + 1
        end
    end
    for _, row in ipairs(MySQL.query.await([[SELECT profile_id, AVG((medical + driving + communication + conduct) / 4) AS average, MAX(created_at) AS latest
        FROM ems_mdt_evaluations WHERE profile_id IN (?) GROUP BY profile_id]], { ids })) do
        scores[row.profile_id] = { average = math.floor((tonumber(row.average) or 0) * 10 + 0.5) / 10, latest = tonumber(row.latest) }
    end

    local list = {}
    for _, row in ipairs(rows) do
        local score = scores[row.id]
        list[#list + 1] = {
            staff = MDT.staffRef(MDT.byId[row.id] or row),
            passed = passed[row.id] or 0,
            total = #Config.TrainingModules,
            requested = requested[row.id] or 0,
            averageScore = score and score.average,
            lastEvaluationAt = score and score.latest,
        }
    end
    return list
end)

MDT.register('cadets:get', function(ctx, data)
    local id = MDT.id(data.id)
    if id ~= ctx.profile.id and not ctx.profile.leader then MDT.fail('You can only open your own training record.') end
    local staff = MDT.requireStaff(id)
    return {
        staff = MDT.staffRef(staff),
        modules = (moduleList(id)),
        evaluations = evaluationRows(MySQL.query.await(
            'SELECT * FROM ems_mdt_evaluations WHERE profile_id = ? ORDER BY created_at DESC LIMIT 50', { id })),
    }
end)

MDT.register('cadets:evaluations', function(ctx)
    if ctx.profile.leader then
        return evaluationRows(MySQL.query.await('SELECT * FROM ems_mdt_evaluations ORDER BY created_at DESC LIMIT 100'))
    end
    return evaluationRows(MySQL.query.await(
        'SELECT * FROM ems_mdt_evaluations WHERE profile_id = ? ORDER BY created_at DESC LIMIT 100', { ctx.profile.id }))
end)

MDT.register('cadets:enroll', { leader = true }, function(ctx, data)
    local staff = requireOther(ctx, data.staffId)
    local enrolled = data.enrolled == true
    if MDT.bool(staff.is_cadet) == enrolled then
        MDT.fail(enrolled and 'This medic is already enrolled.' or 'This medic is not enrolled.')
    end
    MySQL.update.await('UPDATE ems_mdt_profiles SET is_cadet = ? WHERE id = ?', { enrolled and 1 or 0, staff.id })
    if MDT.byId[staff.id] then
        MDT.byId[staff.id].is_cadet = enrolled
        MDT.push(MDT.byId[staff.id], 'me')
    end
    MDT.notify(staff.id, {
        kind = 'training', page = 'cadets', child = 'training',
        title = enrolled and 'You were enrolled in cadet training' or 'Your cadet training has ended',
        body = enrolled and 'Work through the modules and ask for a sign-off when you are ready.' or '',
    })
    MDT.log(ctx.profile, enrolled and 'Enrolled a cadet' or 'Removed a cadet from training', staff.id)
    MDT.pushAll('cadets')
end)

MDT.register('cadets:signoff', { leader = true }, function(ctx, data)
    local staff = requireOther(ctx, data.id)
    local module = MDT.pick(data.key, 'The training module', Config.TrainingModules, 'key')
    if data.status ~= 'passed' and data.status ~= 'failed' then MDT.fail('Choose passed or failed.') end
    local score = MDT.int(data.score, 'The score', 0, 100)
    local note = MDT.str(data.note, 'The note', 255, true)
    local before = MySQL.scalar.await('SELECT status FROM ems_mdt_training WHERE profile_id = ? AND module_key = ?', { staff.id, module.key })
    MySQL.query.await([[INSERT INTO ems_mdt_training (profile_id, module_key, status, score, note, signed_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE status = VALUES(status), score = VALUES(score), note = VALUES(note), signed_by = VALUES(signed_by), updated_at = VALUES(updated_at)]],
        { staff.id, module.key, data.status, score, note, ctx.profile.id, MDT.now() })

    local passedNow = data.status == 'passed'
    MDT.notify(staff.id, {
        kind = 'training', page = 'cadets', child = 'training',
        title = (passedNow and 'You passed %s' or 'Try %s again'):format(module.label),
        body = ('Score: %d. Signed by %s.'):format(score, ctx.profile.name),
    })
    MDT.log(ctx.profile, passedNow and 'Passed a training module' or 'Failed a training module', staff.id,
        ('%s, score %d'):format(module.label, score))

    if passedNow and before ~= 'passed' then
        local _, passed = moduleList(staff.id)
        if passed == #Config.TrainingModules then
            MDT.notify(staff.id, { kind = 'training', page = 'cadets', child = 'training',
                title = 'You finished every training module', body = 'Leadership has been told.' })
            MDT.notify(MDT.leaderIds(staff.id), { kind = 'training', page = 'cadets', child = 'list',
                title = ('%s finished every training module'):format(staff.name), body = 'Open Cadet Operations to review the record.' })
        end
    end
    MDT.pushAll('cadets')
end)

MDT.register('cadets:evaluate', { leader = true }, function(ctx, data)
    local staff = requireOther(ctx, data.id)
    local medical = MDT.int(data.medical, 'Medical skill', 1, 5)
    local driving = MDT.int(data.driving, 'Driving', 1, 5)
    local communication = MDT.int(data.communication, 'Communication', 1, 5)
    local conduct = MDT.int(data.conduct, 'Conduct', 1, 5)
    local note = MDT.str(data.note, 'The note', 500, true)
    MySQL.insert.await([[INSERT INTO ems_mdt_evaluations (profile_id, evaluator_id, medical, driving, communication, conduct, note, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)]], { staff.id, ctx.profile.id, medical, driving, communication, conduct, note, MDT.now() })
    MDT.notify(staff.id, { kind = 'training', page = 'cadets', child = 'evaluations',
        title = 'You have a new evaluation', body = ('Written by %s.'):format(ctx.profile.name) })
    MDT.log(ctx.profile, 'Evaluated a medic', staff.id,
        ('Medical %d, driving %d, communication %d, conduct %d'):format(medical, driving, communication, conduct))
    MDT.pushAll('cadets')
end)
