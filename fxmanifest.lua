fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name 'ems_mdt'
description 'ASMD EMS tablet for ESX'
version '1.0.0'

ui_page 'web/dist/index.html'

files {
    'web/dist/index.html',
    'web/dist/assets/*',
}

shared_scripts {
    '@ox_lib/init.lua',
    'config.lua',
}

client_script 'client/main.lua'

server_scripts {
    '@oxmysql/lib/MySQL.lua',
    'server/schema.lua',          -- database tables
    'server/core.lua',            -- MDT table, permissions, profiles, missions, API router
    'server/exam_questions.lua',  -- server only, so players cannot read the answers
    'server/notifications.lua',
    'server/reports.lua',
    'server/dispatch.lua',
    'server/units.lua',
    'server/dashboard.lua',
    'server/awards.lua',
    'server/leave.lua',
    'server/mail.lua',
    'server/court.lua',
    'server/promotion.lua',
    'server/cadets.lua',
    'server/progression.lua',
    'server/supervision.lua',
    'server/roster.lua',
}

dependencies {
    'es_extended',
    'oxmysql',
    'ox_lib',
}
