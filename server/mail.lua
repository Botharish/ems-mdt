-- Internal mail. Each recipient gets their own row, so read and deleted states never mix.

local MAX_RECIPIENTS = 25
local SEND_COOLDOWN = 5 -- seconds between two sends from the same person
local lastSent = {}     -- [profile id] = time

local function mailRow(row, people)
    return {
        id = row.id,
        subject = row.subject,
        preview = (row.preview:gsub('%s+', ' ')),
        from = people[row.sender_id],
        to = people[row.recipient_id],
        read = MDT.bool(row.is_read),
        createdAt = row.created_at,
    }
end

-- The message, if I sent or received it and have not deleted it.
local function requireMail(ctx, value)
    return MySQL.single.await([[SELECT *, LEFT(body, 140) AS preview FROM ems_mdt_mail
        WHERE id = ? AND ((recipient_id = ? AND recipient_deleted = 0) OR (sender_id = ? AND sender_deleted = 0))]],
        { MDT.id(value), ctx.profile.id, ctx.profile.id }) or MDT.fail('That message no longer exists.')
end

MDT.register('mail:list', function(ctx, data)
    local where
    if data.box == 'inbox' then
        where = 'recipient_id = ? AND recipient_deleted = 0'
    elseif data.box == 'sent' then
        where = 'sender_id = ? AND sender_deleted = 0'
    else
        MDT.fail('Choose the inbox or sent mail.')
    end
    local rows = MySQL.query.await(([[SELECT id, sender_id, recipient_id, subject, is_read, created_at, LEFT(body, 140) AS preview
        FROM ems_mdt_mail WHERE %s ORDER BY id DESC LIMIT 100]]):format(where), { ctx.profile.id })

    local ids = {}
    for _, row in ipairs(rows) do
        ids[#ids + 1] = row.sender_id
        ids[#ids + 1] = row.recipient_id
    end
    local people = MDT.staffMap(ids)

    local list = {}
    for _, row in ipairs(rows) do list[#list + 1] = mailRow(row, people) end
    return list
end)

MDT.register('mail:get', function(ctx, data)
    local row = requireMail(ctx, data.id)
    if row.recipient_id == ctx.profile.id and not MDT.bool(row.is_read) then
        MySQL.update.await('UPDATE ems_mdt_mail SET is_read = 1 WHERE id = ?', { row.id })
        row.is_read = true
        MDT.push(ctx.profile, 'mail')
    end
    local mail = mailRow(row, MDT.staffMap({ row.sender_id, row.recipient_id }))
    mail.body = row.body
    return mail
end)

MDT.register('mail:send', function(ctx, data)
    local subject = MDT.str(data.subject, 'Subject', 120)
    local body = MDT.str(data.body, 'Message', 5000)

    local ids, seen = {}, {}
    for _, value in ipairs(type(data.to) == 'table' and data.to or {}) do
        local id = MDT.id(value)
        if id == ctx.profile.id then MDT.fail('You cannot send mail to yourself. Remove your name from the recipients.') end
        if not seen[id] then
            seen[id] = true
            ids[#ids + 1] = id
        end
        if #ids > MAX_RECIPIENTS then
            MDT.fail(('You can send to up to %d people at once.'):format(MAX_RECIPIENTS))
        end
    end
    if #ids == 0 then MDT.fail('Choose at least one recipient.') end

    local active = MySQL.query.await('SELECT id FROM ems_mdt_profiles WHERE active = 1 AND id IN (?)', { ids })
    if #active ~= #ids then MDT.fail('One of the recipients is no longer in the department. Choose the recipients again.') end

    local now = MDT.now()
    if now - (lastSent[ctx.profile.id] or 0) < SEND_COOLDOWN then
        MDT.fail('You just sent a message. Wait a few seconds and send again.')
    end
    lastSent[ctx.profile.id] = now

    local queries = {}
    for _, id in ipairs(ids) do
        queries[#queries + 1] = {
            query = 'INSERT INTO ems_mdt_mail (sender_id, recipient_id, subject, body, created_at) VALUES (?, ?, ?, ?, ?)',
            values = { ctx.profile.id, id, subject, body, now },
        }
    end
    if not MySQL.transaction.await(queries) then
        lastSent[ctx.profile.id] = nil
        MDT.fail('The message was not sent. Try again.')
    end

    MDT.notify(ids, { kind = 'mail', page = 'mail', title = ('New mail from %s'):format(ctx.profile.name), body = subject })
    for _, id in ipairs(ids) do
        if MDT.byId[id] then MDT.push(MDT.byId[id], 'mail') end
    end
    MDT.push(ctx.profile, 'mail')
end)

MDT.register('mail:delete', function(ctx, data)
    local row = requireMail(ctx, data.id)
    MySQL.update.await([[UPDATE ems_mdt_mail SET
            recipient_deleted = IF(recipient_id = ?, 1, recipient_deleted),
            sender_deleted = IF(sender_id = ?, 1, sender_deleted)
        WHERE id = ?]], { ctx.profile.id, ctx.profile.id, row.id })
    MDT.push(ctx.profile, 'mail')
end)
