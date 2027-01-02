"""Names the parts of the integration share."""

DOMAIN = "tessera_floor_plan"
SIGNAL = DOMAIN + "_{}"  # a plan was saved; filled in with its entry's id
SWITCHED = DOMAIN + "_{}_switched"  # a lamp or socket of a plan was switched
LAMPS = "lamps"  # in place of an entity: how many lamps of the plan are on
