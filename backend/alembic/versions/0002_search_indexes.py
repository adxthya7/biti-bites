"""trigram search indexes"""
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = depends_on = None


def upgrade():
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.execute("CREATE INDEX ix_restaurants_name_trgm ON restaurants USING gin (lower(name) gin_trgm_ops)")
    op.execute("CREATE INDEX ix_locations_locality_trgm ON restaurant_locations USING gin (lower(locality) gin_trgm_ops)")
    op.execute("CREATE INDEX ix_locations_address_trgm ON restaurant_locations USING gin (lower(address) gin_trgm_ops)")


def downgrade():
    for name in ("ix_locations_address_trgm", "ix_locations_locality_trgm", "ix_restaurants_name_trgm"):
        op.execute(f"DROP INDEX IF EXISTS {name}")
