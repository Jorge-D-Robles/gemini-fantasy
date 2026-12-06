extends Resource
class_name AbilityData
## Data definition for a spell or special battle skill.

enum Element { NONE, FIRE, ICE, LIGHTNING, HEAL }
enum TargetScope { SINGLE_ENEMY, SINGLE_ALLY, SELF }

@export var id: String = ""
@export var display_name: String = ""
@export_multiline var description: String = ""
@export var mp_cost: int = 5
@export var power: int = 12
@export var element: Element = Element.NONE
@export var target_scope: TargetScope = TargetScope.SINGLE_ENEMY
@export var status_to_apply: StatusEffect = null
@export_range(0.0, 1.0, 0.05) var status_chance: float = 1.0
