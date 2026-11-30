-- Allow workflow attribution (LabOrder/RadiologyOrder.releasedByUserId) and
-- refresh-token rotation pointers (RefreshToken.replacedById) to be updated
-- without tripping the parent-ownership guard when child records already exist.
-- Hospital/branch membership of releasedByUserId continues to be enforced by
-- foreign keys and *_related_scope_guard triggers.

CREATE OR REPLACE FUNCTION "uyirinai_guard_parent_scope_update"() RETURNS trigger
LANGUAGE plpgsql AS $uyirinai$
DECLARE
  v_old jsonb := to_jsonb(OLD);
  v_new jsonb := to_jsonb(NEW);
  v_scope_changed boolean := FALSE;
  v_key_column record;
  v_fk record;
  v_has_child boolean;
BEGIN
  FOR v_key_column IN
    SELECT DISTINCT a.attname
      FROM pg_attribute a
     WHERE a.attrelid = TG_RELID AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attname NOT IN ('releasedByUserId', 'replacedById')
       AND (
         a.attname IN ('hospitalId', 'branchId', 'departmentId', 'wardId', 'bedId', 'registrationBranchId')
         OR a.attnum IN (
           SELECT unnest(c.conkey)
             FROM pg_constraint c
            WHERE c.conrelid = TG_RELID AND c.contype IN ('f', 'p')
         )
       )
  LOOP
    IF (v_old -> (v_key_column.attname::text)) IS DISTINCT FROM (v_new -> (v_key_column.attname::text)) THEN
      v_scope_changed := TRUE;
      EXIT;
    END IF;
  END LOOP;
  IF NOT v_scope_changed THEN RETURN NEW; END IF;

  FOR v_fk IN
    SELECT child_ns.nspname AS child_schema,
           child_rel.relname AS child_table,
           string_agg(
             format('%I::text = %L', child_att.attname, to_jsonb(OLD)->>parent_att.attname),
             ' AND ' ORDER BY child_key.ord
           ) AS child_predicate
      FROM pg_constraint c
      JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS child_key(attnum, ord) ON TRUE
      JOIN LATERAL unnest(c.confkey) WITH ORDINALITY AS parent_key(attnum, ord)
        ON parent_key.ord = child_key.ord
      JOIN pg_attribute child_att
        ON child_att.attrelid = c.conrelid AND child_att.attnum = child_key.attnum
      JOIN pg_attribute parent_att
        ON parent_att.attrelid = c.confrelid AND parent_att.attnum = parent_key.attnum
      JOIN pg_class child_rel ON child_rel.oid = c.conrelid
      JOIN pg_namespace child_ns ON child_ns.oid = child_rel.relnamespace
     WHERE c.contype = 'f' AND c.confrelid = TG_RELID
     GROUP BY c.oid, c.conrelid, child_ns.nspname, child_rel.relname
  LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I.%I WHERE %s)', v_fk.child_schema, v_fk.child_table, v_fk.child_predicate)
      INTO v_has_child;
    IF v_has_child THEN
      RAISE EXCEPTION 'Cannot change scope or relationship keys on table % while dependent records exist', TG_TABLE_NAME;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$uyirinai$;
