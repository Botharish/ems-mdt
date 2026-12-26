-- Notification section. Entries are created with MDT.notify in core.lua.
-- The 'me' push after a change refreshes the unread counter in the tablet.

MDT.register('notifications:list', function(ctx)
    local list = {}
    for index, row in ipairs(MySQL.query.await(
        'SELECT * FROM ems_mdt_notifications WHERE profile_id = ? ORDER BY id DESC LIMIT 100', { ctx.profile.id })) do
        list[index] = {
            id = row.id, kind = row.kind, title = row.title, body = row.body, page = row.link_page,
            child = row.link_child, read = MDT.bool(row.is_read), createdAt = row.created_at,
        }
    end
    return list
end)

-- Without an id, everything is marked as read.
MDT.register('notifications:read', function(ctx, data)
    if data.id ~= nil then
        MySQL.update.await('UPDATE ems_mdt_notifications SET is_read = 1 WHERE id = ? AND profile_id = ?', { MDT.id(data.id), ctx.profile.id })
    else
        MySQL.update.await('UPDATE ems_mdt_notifications SET is_read = 1 WHERE profile_id = ? AND is_read = 0', { ctx.profile.id })
    end
    MDT.push(ctx.profile, 'me')
end)

MDT.register('notifications:delete', function(ctx, data)
    MySQL.update.await('DELETE FROM ems_mdt_notifications WHERE id = ? AND profile_id = ?', { MDT.id(data.id), ctx.profile.id })
    MDT.push(ctx.profile, 'me')
end)

MDT.register('notifications:broadcast', { leader = true }, function(ctx, data)
    local title = MDT.str(data.title, 'Title', 120)
    local body = MDT.str(data.body, 'Message', 500)
    local ids = {}
    for _, row in ipairs(MySQL.query.await('SELECT id FROM ems_mdt_profiles WHERE active = 1')) do ids[#ids + 1] = row.id end
    MDT.notify(ids, { kind = 'notice', title = title, body = body, page = 'notifications' })
    MDT.log(ctx.profile, 'Sent a notice to all staff', nil, title)
end)
