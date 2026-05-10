INSERT INTO tenants (name, slug, domain, is_pilot)
VALUES ('UMP Pilot', 'ump', 'ump.example.edu', TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO tenant_branding (tenant_id, product_name, primary_color, accent_color)
SELECT id, 'CyberAwe', '#105c6e', '#f0b429'
FROM tenants
WHERE slug = 'ump'
ON CONFLICT (tenant_id) DO NOTHING;

