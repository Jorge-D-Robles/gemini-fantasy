extends Resource
class_name EnemyData
## Data definition for an enemy species, its stats, affinities, AI, and rewards.

enum AIType { AGGRESSIVE, CAUTIOUS, BALANCED }

@export var id: String = ""
@export var display_name: String = ""
@export var sprite: Texture2D

@export_group("Stats")
@export var max_hp: int = 30
@export var max_mp: int = 10
@export var attack: int = 10
@export var defense: int = 4
@export var speed: int = 8
@export var ai_type: AIType = AIType.BALANCED

@export_group("Elemental Affinities")
@export var weaknesses: Array[AbilityData.Element] = []
@export var resistances: Array[AbilityData.Element] = []

@export_group("Rewards")
@export var xp_reward: int = 15
@export var gold_reward: int = 10
@export var drop_item: ItemData
@export_range(0.0, 1.0, 0.05) var drop_chance: float = 0.25


func get_element_multiplier(element: AbilityData.Element) -> float:
	if element == AbilityData.Element.NONE or element == AbilityData.Element.HEAL:
		return 1.0
	if weaknesses.has(element):
		return 2.0
	if resistances.has(element):
		return 0.5
	return 1.0
