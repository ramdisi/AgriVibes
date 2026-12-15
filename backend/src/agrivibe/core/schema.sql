CREATE TABLE IF NOT EXISTS farmers (
    id          text PRIMARY KEY,
    name        text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS threads (
    id          uuid PRIMARY KEY,
    farmer_id   text NOT NULL REFERENCES farmers (id) ON DELETE CASCADE,
    title       text NOT NULL,
    created_at  timestamptz NOT NULL,
    updated_at  timestamptz NOT NULL DEFAULT now()
);


CREATE INDEX IF NOT EXISTS threads_by_farmer ON threads (farmer_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS turns (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    thread_id     uuid NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
    position      integer NOT NULL,
    message       text NOT NULL,
    answer        text NOT NULL,
    tools_called  text[] NOT NULL,
    requirements  jsonb,
    findings      jsonb NOT NULL,
    started_at    timestamptz NOT NULL,
    seconds       double precision NOT NULL,
    UNIQUE (thread_id, position)
);