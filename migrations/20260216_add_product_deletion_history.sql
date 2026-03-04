-- Product deletion history table for admin audit trail
-- Stores snapshot details before a product is deleted.

CREATE TABLE IF NOT EXISTS product_deletion_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID,
  product_name VARCHAR(255) NOT NULL,
  barcode VARCHAR(100),
  brand VARCHAR(100),
  price DECIMAL(10, 2),
  total_stock INTEGER NOT NULL DEFAULT 0,
  inventory_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  delete_context VARCHAR(20) DEFAULT 'single',
  notes TEXT,
  deleted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_deletion_history_deleted_at
  ON product_deletion_history(deleted_at DESC);

CREATE INDEX IF NOT EXISTS idx_product_deletion_history_product_id
  ON product_deletion_history(product_id);

ALTER TABLE product_deletion_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view product deletion history" ON product_deletion_history;
CREATE POLICY "Admins can view product deletion history"
  ON product_deletion_history
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM users
      WHERE users.id = auth.uid()
        AND users.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins can insert product deletion history" ON product_deletion_history;
CREATE POLICY "Admins can insert product deletion history"
  ON product_deletion_history
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM users
      WHERE users.id = auth.uid()
        AND users.role = 'admin'
    )
  );
