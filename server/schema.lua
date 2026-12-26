-- Tables are created when the resource starts, so there is no SQL file to import.
-- Times are unix seconds (INT). Days are 'YYYY-MM-DD' (CHAR 10).
-- Only yes/no columns use TINYINT(1), because oxmysql returns those as booleans.

local TAIL = ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'

Schema = {
    [[CREATE TABLE IF NOT EXISTS ems_mdt_profiles (
        id INT NOT NULL AUTO_INCREMENT,
        identifier VARCHAR(80) NOT NULL,
        name VARCHAR(80) NOT NULL DEFAULT '',
        grade INT NOT NULL DEFAULT 0,
        grade_since CHAR(10) NOT NULL,
        callsign VARCHAR(12) NULL,
        avatar VARCHAR(255) NULL,
        is_cadet TINYINT(1) NOT NULL DEFAULT 0,
        joined_at INT NOT NULL,
        last_seen INT NOT NULL,
        active TINYINT(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (id), UNIQUE KEY uq_identifier (identifier), KEY idx_active (active))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_activity (
        profile_id INT NOT NULL,
        day CHAR(10) NOT NULL,
        metric VARCHAR(32) NOT NULL,
        amount INT NOT NULL DEFAULT 0,
        PRIMARY KEY (profile_id, day, metric), KEY idx_day (day, metric))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_missions (
        mission_key VARCHAR(40) NOT NULL,
        kind VARCHAR(10) NOT NULL,
        label VARCHAR(80) NOT NULL,
        description VARCHAR(255) NOT NULL DEFAULT '',
        metric VARCHAR(32) NOT NULL,
        target INT NOT NULL,
        enabled TINYINT(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (mission_key))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_mission_log (
        id INT NOT NULL AUTO_INCREMENT,
        profile_id INT NOT NULL,
        mission_key VARCHAR(40) NOT NULL,
        period VARCHAR(16) NOT NULL,
        completed_at INT NOT NULL,
        PRIMARY KEY (id), UNIQUE KEY uq_once (profile_id, mission_key, period))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_notifications (
        id INT NOT NULL AUTO_INCREMENT,
        profile_id INT NOT NULL,
        kind VARCHAR(20) NOT NULL,
        title VARCHAR(120) NOT NULL,
        body VARCHAR(500) NOT NULL DEFAULT '',
        link_page VARCHAR(30) NULL,
        link_child VARCHAR(30) NULL,
        is_read TINYINT(1) NOT NULL DEFAULT 0,
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_profile (profile_id, is_read))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_mail (
        id INT NOT NULL AUTO_INCREMENT,
        sender_id INT NOT NULL,
        recipient_id INT NOT NULL,
        subject VARCHAR(120) NOT NULL,
        body TEXT NOT NULL,
        is_read TINYINT(1) NOT NULL DEFAULT 0,
        sender_deleted TINYINT(1) NOT NULL DEFAULT 0,
        recipient_deleted TINYINT(1) NOT NULL DEFAULT 0,
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_recipient (recipient_id), KEY idx_sender (sender_id))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_leave (
        id INT NOT NULL AUTO_INCREMENT,
        profile_id INT NOT NULL,
        type VARCHAR(20) NOT NULL,
        from_day CHAR(10) NOT NULL,
        to_day CHAR(10) NOT NULL,
        days INT NOT NULL,
        reason VARCHAR(500) NOT NULL DEFAULT '',
        status VARCHAR(12) NOT NULL DEFAULT 'pending',
        reviewed_by INT NULL,
        note VARCHAR(255) NULL,
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_profile (profile_id), KEY idx_status (status))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_awards (
        id INT NOT NULL AUTO_INCREMENT,
        profile_id INT NOT NULL,
        type VARCHAR(30) NOT NULL,
        citation VARCHAR(500) NOT NULL DEFAULT '',
        given_by INT NOT NULL,
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_profile (profile_id))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_court_cases (
        id INT NOT NULL AUTO_INCREMENT,
        title VARCHAR(120) NOT NULL,
        hearing_at INT NOT NULL,
        location VARCHAR(120) NOT NULL DEFAULT '',
        judge VARCHAR(80) NOT NULL DEFAULT '',
        summary TEXT NOT NULL,
        verdict VARCHAR(500) NULL,
        status VARCHAR(16) NOT NULL DEFAULT 'scheduled',
        created_by INT NOT NULL,
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_status (status))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_court_staff (
        case_id INT NOT NULL,
        profile_id INT NOT NULL,
        response VARCHAR(12) NOT NULL DEFAULT 'pending',
        PRIMARY KEY (case_id, profile_id))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_court_statements (
        id INT NOT NULL AUTO_INCREMENT,
        case_id INT NOT NULL,
        profile_id INT NOT NULL,
        body TEXT NOT NULL,
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_case (case_id))]] .. TAIL,

    -- Closed calls only. Live calls stay in memory and keep their id when they are saved here.
    [[CREATE TABLE IF NOT EXISTS ems_mdt_calls (
        id INT NOT NULL,
        code VARCHAR(16) NOT NULL DEFAULT '',
        title VARCHAR(120) NOT NULL,
        description VARCHAR(500) NOT NULL DEFAULT '',
        priority SMALLINT NOT NULL DEFAULT 2,
        location VARCHAR(120) NOT NULL DEFAULT '',
        caller VARCHAR(80) NOT NULL DEFAULT '',
        outcome VARCHAR(20) NOT NULL,
        note VARCHAR(500) NOT NULL DEFAULT '',
        created_by INT NULL,
        closed_by INT NULL,
        created_at INT NOT NULL,
        closed_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_closed (closed_at))]] .. TAIL,

    -- rewarded = this call or report counted towards the medic's missions
    [[CREATE TABLE IF NOT EXISTS ems_mdt_call_responders (
        call_id INT NOT NULL,
        profile_id INT NOT NULL,
        rewarded TINYINT(1) NOT NULL DEFAULT 0,
        PRIMARY KEY (call_id, profile_id), KEY idx_profile (profile_id))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_reports (
        id INT NOT NULL AUTO_INCREMENT,
        author_id INT NOT NULL,
        call_id INT NULL,
        type VARCHAR(20) NOT NULL,
        patient VARCHAR(80) NOT NULL,
        summary TEXT NOT NULL,
        treatment TEXT NOT NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'submitted',
        rewarded TINYINT(1) NOT NULL DEFAULT 0,
        reviewed_by INT NULL,
        note VARCHAR(255) NULL,
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_author (author_id), KEY idx_status (status), KEY idx_call (call_id))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_ratings (
        id INT NOT NULL AUTO_INCREMENT,
        profile_id INT NOT NULL,
        stars SMALLINT NOT NULL,
        comment VARCHAR(255) NOT NULL DEFAULT '',
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_profile (profile_id, created_at))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_exams (
        id INT NOT NULL AUTO_INCREMENT,
        profile_id INT NOT NULL,
        from_grade INT NOT NULL,
        target_grade INT NOT NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'requested',
        scheduled_at INT NULL,
        started_at INT NULL,
        score INT NULL,
        examiner_id INT NULL,
        note VARCHAR(255) NULL,
        created_at INT NOT NULL,
        updated_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_profile (profile_id), KEY idx_status (status))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_training (
        profile_id INT NOT NULL,
        module_key VARCHAR(40) NOT NULL,
        status VARCHAR(12) NOT NULL,
        score INT NULL,
        note VARCHAR(255) NULL,
        signed_by INT NULL,
        updated_at INT NOT NULL,
        PRIMARY KEY (profile_id, module_key))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_evaluations (
        id INT NOT NULL AUTO_INCREMENT,
        profile_id INT NOT NULL,
        evaluator_id INT NOT NULL,
        medical SMALLINT NOT NULL,
        driving SMALLINT NOT NULL,
        communication SMALLINT NOT NULL,
        conduct SMALLINT NOT NULL,
        note VARCHAR(500) NOT NULL DEFAULT '',
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_profile (profile_id))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_conduct (
        id INT NOT NULL AUTO_INCREMENT,
        profile_id INT NOT NULL,
        type VARCHAR(16) NOT NULL,
        reason VARCHAR(500) NOT NULL,
        issued_by INT NOT NULL,
        active TINYINT(1) NOT NULL DEFAULT 1,
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_profile (profile_id))]] .. TAIL,

    [[CREATE TABLE IF NOT EXISTS ems_mdt_log (
        id INT NOT NULL AUTO_INCREMENT,
        actor_id INT NOT NULL,
        action VARCHAR(80) NOT NULL,
        target_id INT NULL,
        detail VARCHAR(500) NOT NULL DEFAULT '',
        created_at INT NOT NULL,
        PRIMARY KEY (id), KEY idx_created (created_at))]] .. TAIL,
}
