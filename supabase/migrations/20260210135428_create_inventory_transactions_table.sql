
-- Create inventory_transactions table for audit trail
CREATE TABLE inventory_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
    location_type location_type NOT NULL,
    location_id UUID NOT NULL,
    transaction_type transaction_type NOT NULL,
    quantity_change INTEGER NOT NULL,
    previous_quantity INTEGER NOT NULL,
    new_quantity INTEGER NOT NULL,
    reference_id UUID,
    reference_type VARCHAR(50),
    notes TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for inventory_transactions
CREATE INDEX idx_inv_trans_product_id ON inventory_transactions(product_id);
CREATE INDEX idx_inv_trans_location ON inventory_transactions(location_type, location_id);
CREATE INDEX idx_inv_trans_created_at ON inventory_transactions(created_at);
CREATE INDEX idx_inv_trans_type ON inventory_transactions(transaction_type);
CREATE INDEX idx_inv_trans_reference ON inventory_transactions(reference_id, reference_type);
CREATE INDEX idx_inv_trans_created_by ON inventory_transactions(created_by);
;
