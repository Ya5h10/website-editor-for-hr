-- Seed demo company + two collaborator accounts (password: demo123).

INSERT INTO companies (id, name, slug, password_code)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Orbit',
  'orbit',
  'demo123'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO page_configs (company_id, brand_color, config, published_config, version)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  '#3b82f6',
  '[
    {
      "id": "seed-hero",
      "type": "hero",
      "heading": "Join Orbit",
      "subheading": "Build the future of hiring pages with us."
    },
    {
      "id": "seed-values",
      "type": "values_grid",
      "heading": "Our Values",
      "items": [
        { "title": "Clarity", "text": "Simple tools for complex hiring.", "image_url": "" },
        { "title": "Speed", "text": "Ship careers pages in minutes.", "image_url": "" },
        { "title": "Craft", "text": "Brand-first design without the friction.", "image_url": "" }
      ]
    }
  ]'::jsonb,
  '[
    {
      "id": "seed-hero",
      "type": "hero",
      "heading": "Join Orbit",
      "subheading": "Build the future of hiring pages with us."
    },
    {
      "id": "seed-values",
      "type": "values_grid",
      "heading": "Our Values",
      "items": [
        { "title": "Clarity", "text": "Simple tools for complex hiring.", "image_url": "" },
        { "title": "Speed", "text": "Ship careers pages in minutes.", "image_url": "" },
        { "title": "Craft", "text": "Brand-first design without the friction.", "image_url": "" }
      ]
    }
  ]'::jsonb,
  1
)
ON CONFLICT (company_id) DO NOTHING;

INSERT INTO jobs (
  company_id, title, location, work_policy, department, employment_type,
  experience_level, job_type, salary_range, job_slug, description
)
SELECT
  '11111111-1111-1111-1111-111111111111',
  'Senior Frontend Engineer',
  'Remote',
  'Remote',
  'Engineering',
  'Full-time',
  'Senior',
  'Permanent',
  '$140k - $180k',
  'senior-frontend-engineer',
  'Help build the Orbit careers page builder.'
WHERE NOT EXISTS (
  SELECT 1 FROM jobs
  WHERE company_id = '11111111-1111-1111-1111-111111111111'
    AND job_slug = 'senior-frontend-engineer'
);

-- password for both: demo123
INSERT INTO users (id, email, password_hash, display_name, avatar_color)
VALUES
  (
    '22222222-2222-2222-2222-222222222221',
    'alice@orbit.demo',
    '$2b$10$z9hVUGE0m6s89lutMF6Bge0/IkjnyLLyd3AwxivAauDApTjaS7zJ.',
    'Alice',
    '#f97316'
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    'bob@orbit.demo',
    '$2b$10$z9hVUGE0m6s89lutMF6Bge0/IkjnyLLyd3AwxivAauDApTjaS7zJ.',
    'Bob',
    '#22c55e'
  )
ON CONFLICT (email) DO NOTHING;

UPDATE companies
SET created_by = '22222222-2222-2222-2222-222222222221'
WHERE id = '11111111-1111-1111-1111-111111111111'
  AND created_by IS NULL;

INSERT INTO company_members (company_id, user_id, role)
VALUES
  (
    '11111111-1111-1111-1111-111111111111',
    '22222222-2222-2222-2222-222222222221',
    'owner'
  ),
  (
    '11111111-1111-1111-1111-111111111111',
    '22222222-2222-2222-2222-222222222222',
    'editor'
  )
ON CONFLICT (company_id, user_id) DO NOTHING;

INSERT INTO invites (id, company_id, email, token, role, created_by, expires_at)
VALUES (
  '33333333-3333-3333-3333-333333333331',
  '11111111-1111-1111-1111-111111111111',
  NULL,
  'orbit-invite-demo',
  'editor',
  '22222222-2222-2222-2222-222222222221',
  NOW() + INTERVAL '365 days'
)
ON CONFLICT (token) DO NOTHING;
