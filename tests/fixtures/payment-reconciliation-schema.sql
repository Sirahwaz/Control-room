CREATE TABLE public.midad_wallets (
  id uuid PRIMARY KEY,
  address text NOT NULL
);
CREATE TABLE public.midad_wallet_receipts (
  id uuid PRIMARY KEY,
  wallet_id uuid NOT NULL REFERENCES public.midad_wallets(id),
  tx_hash text NOT NULL,
  asset text NOT NULL,
  mint text NOT NULL,
  network text NOT NULL,
  amount numeric NOT NULL,
  direction text NOT NULL,
  slot bigint NOT NULL,
  commitment text NOT NULL,
  evidence jsonb NOT NULL,
  detected_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.midad_payment_intents (
  id uuid PRIMARY KEY,
  expected_amount numeric NOT NULL,
  asset text NOT NULL,
  network text NOT NULL,
  recipient_address text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING',
  expires_at timestamptz,
  receipt_id uuid,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
INSERT INTO public.midad_wallets(id,address) VALUES
 ('10000000-0000-4000-8000-000000000001','0x0000000000000000000000000000000000000001'),
 ('10000000-0000-4000-8000-000000000002','0x0000000000000000000000000000000000000002'),
 ('10000000-0000-4000-8000-000000000003','0x0000000000000000000000000000000000000003'),
 ('10000000-0000-4000-8000-000000000004','0x0000000000000000000000000000000000000004');
INSERT INTO public.midad_payment_intents(id,expected_amount,asset,network,recipient_address,metadata) VALUES
 ('20000000-0000-4000-8000-000000000001',5,'USDC','base','0x0000000000000000000000000000000000000001','{}'),
 ('20000000-0000-4000-8000-000000000002',5,'USDC','base','0x0000000000000000000000000000000000000002','{}'),
 ('20000000-0000-4000-8000-000000000003',5,'USDC','base','0x0000000000000000000000000000000000000002','{}'),
 ('20000000-0000-4000-8000-000000000004',5,'USDC','base','0x0000000000000000000000000000000000000003','{}');
INSERT INTO public.midad_wallet_receipts(id,wallet_id,tx_hash,asset,mint,network,amount,direction,slot,commitment,evidence) VALUES
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','0x'||repeat('1',64),'USDC','0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913','base',5,'inbound',100,'finalized',
  jsonb_build_object('independently_verified',true,'chain_id','8453','recipient','0x0000000000000000000000000000000000000001','contract_address','0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913','confirmations',10)),
 ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','0x'||repeat('2',64),'USDC','0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913','base',5,'inbound',101,'finalized',
  jsonb_build_object('independently_verified',true,'chain_id','8453','recipient','0x0000000000000000000000000000000000000002','contract_address','0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913','confirmations',10)),
 ('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003','0x'||repeat('3',64),'USDC','0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913','base',3,'inbound',102,'finalized',
  jsonb_build_object('independently_verified',true,'chain_id','8453','recipient','0x0000000000000000000000000000000000000003','contract_address','0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913','confirmations',10)),
 ('30000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000004','0x'||repeat('4',64),'USDC','0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913','base',7,'inbound',103,'finalized',
  jsonb_build_object('independently_verified',true,'chain_id','8453','recipient','0x0000000000000000000000000000000000000004','contract_address','0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913','confirmations',10));
