-- Settlement is defined in mike-capacity-ledger.review.sql.
-- Assert the trusted accounting contract exists; never install the legacy overload.
SELECT 'engine_v2.settle_mike_capacity(text)'::regprocedure;
