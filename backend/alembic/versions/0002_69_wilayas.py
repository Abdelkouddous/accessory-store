"""69 wilayas: allow codes 59-69 and correct the numbering of 49-58

Law 26-06 (April 2026) created wilayas 59-69. The original seed also had 49-58 shifted: El M'Ghair was
listed twice (49 and 58) and Timimoun (49) was missing. Existing prices and orders move to the right code.
The seed, which runs on every container start, then fills in the names and adds any missing wilaya.

Revision ID: 0002
Revises: 0001
"""
from collections.abc import Sequence

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CONSTRAINT = op.f("ck_wilayas_code_range")

# (old code, official code). Old 58 was a duplicate of 49 (El M'Ghair).
RENUMBER = [(49, 57), (50, 58), (51, 51), (52, 50), (53, 52), (54, 53), (55, 54), (56, 55), (57, 56)]
# (new wilaya, the wilaya it was split from), used only when downgrading.
PARENT = [(49, 1), (59, 3), (60, 5), (61, 7), (62, 12), (63, 13), (64, 14), (65, 17), (66, 17), (67, 26), (68, 28), (69, 32)]


def _values(pairs: list[tuple[int, int]]) -> str:
    return ", ".join(f"({a}, {b})" for a, b in pairs)


def _move_wilayas(pairs: list[tuple[int, int]]) -> None:
    # One statement: every row reads the values from before the update, so swaps are safe.
    op.execute(f"""
        UPDATE wilayas AS w
        SET name_ar = o.name_ar, name_fr = o.name_fr, home_price = o.home_price,
            desk_price = o.desk_price, available = o.available, updated_at = now()
        FROM (VALUES {_values(pairs)}) AS m(src, dst) JOIN wilayas AS o ON o.code = m.src
        WHERE w.code = m.dst
    """)


def _move_orders(pairs: list[tuple[int, int]]) -> None:
    op.execute(f"""
        UPDATE orders SET wilaya_code = m.dst
        FROM (VALUES {_values(pairs)}) AS m(src, dst)
        WHERE orders.wilaya_code = m.src AND m.src <> m.dst
    """)


def upgrade() -> None:
    op.drop_constraint(CONSTRAINT, "wilayas", type_="check")
    op.create_check_constraint(CONSTRAINT, "wilayas", "code BETWEEN 1 AND 69")
    _move_orders([*RENUMBER, (58, 57)])
    _move_wilayas([*RENUMBER, (1, 49)])  # Timimoun starts with the prices of Adrar, its former wilaya
    op.execute("UPDATE wilayas SET name_ar = 'تيميمون', name_fr = 'Timimoun' WHERE code = 49")


def downgrade() -> None:
    # Wilayas that did not exist before go back to the one they were split from.
    _move_orders([*PARENT, *[(new, old) for old, new in RENUMBER]])
    op.execute("DELETE FROM wilayas WHERE code > 58")
    _move_wilayas([*[(new, old) for old, new in RENUMBER], (57, 58)])
    op.drop_constraint(CONSTRAINT, "wilayas", type_="check")
    op.create_check_constraint(CONSTRAINT, "wilayas", "code BETWEEN 1 AND 58")
