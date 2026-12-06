extends Node
class_name BattleState
## Base class for all battle states.

var battle_manager: BattleManager  # Set by BattleManager during _ready()


func enter(_context: Dictionary = {}) -> void:
	pass


func process(_delta: float) -> void:
	pass


func exit() -> void:
	pass
