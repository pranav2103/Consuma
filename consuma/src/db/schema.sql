-- API Scheduler Database Schema

-- Targets table: stores URL, method, headers, and body template
CREATE TABLE IF NOT EXISTS targets (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    method TEXT NOT NULL DEFAULT 'GET',
    headers TEXT DEFAULT '{}',
    body_template TEXT,
    timeout_ms INTEGER DEFAULT 30000,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Schedules table: stores schedule configuration and state
CREATE TABLE IF NOT EXISTS schedules (
    id TEXT PRIMARY KEY,
    target_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('interval', 'window')),
    interval_seconds INTEGER NOT NULL,
    duration_seconds INTEGER,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
    started_at TEXT,
    ends_at TEXT,
    last_run_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (target_id) REFERENCES targets(id) ON DELETE RESTRICT
);

-- Runs table: stores individual execution records
CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    schedule_id TEXT NOT NULL,
    scheduled_at TEXT NOT NULL,
    started_at TEXT,
    completed_at TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'success', 'failed')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE,
    UNIQUE (schedule_id, scheduled_at)
);

-- Attempts table: stores request/response details for each attempt
CREATE TABLE IF NOT EXISTS attempts (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    attempt_number INTEGER NOT NULL DEFAULT 1,
    status_code INTEGER,
    error_type TEXT CHECK (error_type IN ('none', 'timeout', 'dns', 'connection', '4xx', '5xx')),
    latency_ms INTEGER,
    response_size INTEGER,
    request_snapshot TEXT,
    response_snapshot TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (run_id) REFERENCES runs(id) ON DELETE CASCADE
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_schedules_target_id ON schedules(target_id);
CREATE INDEX IF NOT EXISTS idx_schedules_status ON schedules(status);
CREATE INDEX IF NOT EXISTS idx_runs_schedule_id ON runs(schedule_id);
CREATE INDEX IF NOT EXISTS idx_runs_status ON runs(status);
CREATE INDEX IF NOT EXISTS idx_runs_scheduled_at ON runs(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_attempts_run_id ON attempts(run_id);
