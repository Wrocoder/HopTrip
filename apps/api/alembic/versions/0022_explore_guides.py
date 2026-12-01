"""Add immutable Explore guide revisions and their publication journal."""
import sqlalchemy as sa
from alembic import op

revision = "0022_explore_guides"
down_revision = "0021_telegram_alerts"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('explore_cities',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('country', sa.String(length=2), nullable=False),
    sa.Column('slug', sa.String(length=100), nullable=False),
    sa.Column('qid', sa.String(length=32), nullable=True),
    sa.Column('destination_id', sa.Integer(), nullable=True),
    sa.ForeignKeyConstraint(['destination_id'], ['destinations.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('country', 'slug'),
    sa.UniqueConstraint('qid')
    )
    op.create_table('explore_revisions',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('city_id', sa.Integer(), nullable=False),
    sa.Column('checksum', sa.String(length=64), nullable=False),
    sa.Column('region', sa.String(), nullable=False),
    sa.Column('translations', sa.JSON(), nullable=False),
    sa.Column('actor', sa.String(length=100), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['city_id'], ['explore_cities.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('city_id', 'checksum'),
    sa.UniqueConstraint('city_id', 'id')
    )
    op.create_table('explore_aliases',
    sa.Column('revision_id', sa.Integer(), nullable=False),
    sa.Column('locale', sa.String(length=8), nullable=False),
    sa.Column('term', sa.String(length=200), nullable=False),
    sa.ForeignKeyConstraint(['revision_id'], ['explore_revisions.id'], ),
    sa.PrimaryKeyConstraint('revision_id', 'locale', 'term')
    )
    op.create_index(op.f('ix_explore_aliases_term'), 'explore_aliases', ['term'], unique=False)
    op.create_table('explore_changes',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('revision_id', sa.Integer(), nullable=False),
    sa.Column('previous_id', sa.Integer(), nullable=True),
    sa.Column('operation', sa.String(length=12), nullable=False),
    sa.Column('actor', sa.String(length=100), nullable=False),
    sa.Column('changed_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['previous_id'], ['explore_revisions.id'], ),
    sa.ForeignKeyConstraint(['revision_id'], ['explore_revisions.id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_explore_changes_revision_id'), 'explore_changes', ['revision_id'], unique=False)
    op.create_table('explore_items',
    sa.Column('revision_id', sa.Integer(), nullable=False),
    sa.Column('rank', sa.Integer(), nullable=False),
    sa.Column('poi_id', sa.String(length=100), nullable=False),
    sa.Column('latitude', sa.Float(), nullable=False),
    sa.Column('longitude', sa.Float(), nullable=False),
    sa.Column('snapshot', sa.JSON(), nullable=False),
    sa.CheckConstraint('latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180'),
    sa.CheckConstraint('rank BETWEEN 1 AND 10'),
    sa.ForeignKeyConstraint(['revision_id'], ['explore_revisions.id'], ),
    sa.PrimaryKeyConstraint('revision_id', 'rank'),
    sa.UniqueConstraint('revision_id', 'poi_id')
    )
    op.create_table('explore_publications',
    sa.Column('city_id', sa.Integer(), nullable=False),
    sa.Column('revision_id', sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(['city_id', 'revision_id'], ['explore_revisions.city_id', 'explore_revisions.id'], ),
    sa.PrimaryKeyConstraint('city_id')
    )
    op.create_table('explore_reviews',
    sa.Column('revision_id', sa.Integer(), nullable=False),
    sa.Column('locale', sa.String(length=2), nullable=False),
    sa.Column('reviewer', sa.String(length=100), nullable=False),
    sa.Column('reviewed_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['revision_id'], ['explore_revisions.id'], ),
    sa.PrimaryKeyConstraint('revision_id', 'locale')
    )


def downgrade():
    op.drop_table('explore_reviews')
    op.drop_table('explore_publications')
    op.drop_table('explore_items')
    op.drop_index(op.f('ix_explore_changes_revision_id'), table_name='explore_changes')
    op.drop_table('explore_changes')
    op.drop_index(op.f('ix_explore_aliases_term'), table_name='explore_aliases')
    op.drop_table('explore_aliases')
    op.drop_table('explore_revisions')
    op.drop_table('explore_cities')
