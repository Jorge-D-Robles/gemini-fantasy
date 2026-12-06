extends Resource
class_name StatusEffect
## Data definition and runtime template for a temporary combat status effect.

enum Kind { POISON, REGEN, STUN, ATK_BUFF, DEF_BUFF }

@export var id: String = ""
@export var display_name: String = ""
@export var kind: Kind = Kind.POISON
@export var magnitude: int = 5
@export var duration: int = 3

var turns_remaining: int = 0
