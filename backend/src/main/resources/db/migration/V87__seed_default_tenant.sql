-- =============================================================================
-- V87: Seed default tenant and backfill existing data
-- =============================================================================
-- Creates the default tenant and root organization, links existing
-- education systems, and assigns existing users/organizations to the tenant.
-- =============================================================================

DO $$
DECLARE
    v_tenant_id BIGINT;
    v_org_id UUID;
    v_edu_system_id BIGINT;
    v_admin_user_id BIGINT := 1;
BEGIN
    -- Check if tenant already exists (idempotent)
    SELECT id INTO v_tenant_id FROM tenants WHERE code = 'MINOBR_RF';
    IF v_tenant_id IS NULL THEN
        -- 1. Create default tenant
        INSERT INTO tenants (code, name, country_code, timezone, locale, language, status,
                             created_by, updated_by)
        VALUES ('MINOBR_RF', 'Министерство образования РФ', 'RU',
                'Europe/Moscow', 'ru-RU', 'ru', 'ACTIVE',
                v_admin_user_id, v_admin_user_id)
        RETURNING id INTO v_tenant_id;

        -- 2. Link all existing education systems to this tenant
        FOR v_edu_system_id IN SELECT id FROM education_system WHERE is_deleted = false AND is_active = true
        LOOP
            INSERT INTO tenant_education_system (tenant_id, education_system_id, enabled, status,
                                                  activated_at, activated_by, created_by, updated_by)
            VALUES (v_tenant_id, v_edu_system_id, true, 'ACTIVE', NOW(), v_admin_user_id,
                    v_admin_user_id, v_admin_user_id)
            ON CONFLICT (tenant_id, education_system_id) DO NOTHING;
        END LOOP;

        -- 3. Create root organization for the tenant (if none exists)
        SELECT id INTO v_org_id FROM organizations WHERE is_default = true LIMIT 1;
        IF v_org_id IS NULL THEN
            v_org_id := gen_random_uuid();
            INSERT INTO organizations (id, version, name, description, is_default, created_at,
                                       created_by_id, created_by_username, tenant_id)
            VALUES (v_org_id, 0, 'Root Organization', 'Automatic root organization', true, NOW(),
                    v_admin_user_id, 'system', v_tenant_id);
        ELSE
            UPDATE organizations SET tenant_id = v_tenant_id WHERE id = v_org_id;
        END IF;

        -- 4. Backfill organizations without tenant_id
        UPDATE organizations SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;

        RAISE NOTICE 'Default tenant MINOBR_RF created with id %', v_tenant_id;
    END IF;

    -- 5. Backfill users without tenant_id (using first available tenant)
    UPDATE users SET tenant_id = v_tenant_id WHERE tenant_id IS NULL;

    RAISE NOTICE 'Backfilled users with tenant_id = %', v_tenant_id;
END $$;
