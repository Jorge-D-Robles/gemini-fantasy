extends BattleState
## Lets the player choose Attack, Magic, Defend, Item, or Flee and pick a target.

var _active_battler: BattlerData
var _pending_ability: AbilityData = null
var _battle_menu: PanelContainer
var _magic_menu: PanelContainer
var _target_select: PanelContainer


func enter(context: Dictionary = {}) -> void:
	_active_battler = context.get("battler")
	_pending_ability = null

	_battle_menu = battle_manager.get_node("BattleUI/BattleMenu")
	_magic_menu = battle_manager.get_node("BattleUI/MagicMenu")
	_target_select = battle_manager.get_node("BattleUI/TargetSelect")

	_battle_menu.action_chosen.connect(_on_action_chosen)
	_magic_menu.ability_selected.connect(_on_ability_selected)
	_magic_menu.cancelled.connect(_on_magic_cancelled)
	_target_select.target_selected.connect(_on_target_selected)
	_target_select.cancelled.connect(_on_target_cancelled)

	_battle_menu.set_flee_enabled(battle_manager.can_flee)
	_battle_menu.show_menu()


func exit() -> void:
	if _battle_menu:
		_battle_menu.hide_menu()
		if _battle_menu.action_chosen.is_connected(_on_action_chosen):
			_battle_menu.action_chosen.disconnect(_on_action_chosen)
	if _magic_menu:
		_magic_menu.hide_spells()
		if _magic_menu.ability_selected.is_connected(_on_ability_selected):
			_magic_menu.ability_selected.disconnect(_on_ability_selected)
		if _magic_menu.cancelled.is_connected(_on_magic_cancelled):
			_magic_menu.cancelled.disconnect(_on_magic_cancelled)
	if _target_select:
		_target_select.hide_targets()
		if _target_select.target_selected.is_connected(_on_target_selected):
			_target_select.target_selected.disconnect(_on_target_selected)
		if _target_select.cancelled.is_connected(_on_target_cancelled):
			_target_select.cancelled.disconnect(_on_target_cancelled)


func _on_action_chosen(action: String) -> void:
	match action:
		"attack":
			_pending_ability = null
			_battle_menu.hide_menu()
			_target_select.show_targets(battle_manager.get_alive_enemies())
		"magic":
			_battle_menu.hide_menu()
			_magic_menu.show_spells(_active_battler)
		"defend":
			battle_manager.transition_to_state("ActionExecute", {
				battler = _active_battler,
				action = "defend",
			})
		"item":
			var consumables := InventoryManager.get_consumables()
			if consumables.is_empty():
				print("No items!")
				_battle_menu.show_menu()
			else:
				var item: ItemData = consumables[0].item
				battle_manager.transition_to_state("ActionExecute", {
					battler = _active_battler,
					action = "item",
					target = _active_battler,
					item = item,
				})
		"flee":
			if not battle_manager.can_flee:
				return
			var success := AIController.attempt_flee(
				battle_manager.get_alive_party(),
				battle_manager.get_alive_enemies(),
			)
			if success:
				print("Escaped!")
				battle_manager.sync_party_to_character_data()
				exit()
				SceneManager.return_from_battle()
			else:
				print("Couldn't escape!")
				battle_manager.transition_to_state("CheckResult")


func _on_ability_selected(ability: AbilityData) -> void:
	_pending_ability = ability
	_magic_menu.hide_spells()
	match ability.target_scope:
		AbilityData.TargetScope.SINGLE_ENEMY:
			_target_select.show_targets(battle_manager.get_alive_enemies())
		AbilityData.TargetScope.SINGLE_ALLY:
			_target_select.show_targets(battle_manager.get_alive_party())
		AbilityData.TargetScope.SELF:
			var self_ability := _pending_ability
			_pending_ability = null
			battle_manager.transition_to_state("ActionExecute", {
				battler = _active_battler,
				action = "magic",
				target = _active_battler,
				ability = self_ability,
			})


func _on_target_selected(target: BattlerData) -> void:
	_target_select.hide_targets()
	if _pending_ability:
		var chosen_ability := _pending_ability
		_pending_ability = null
		battle_manager.transition_to_state("ActionExecute", {
			battler = _active_battler,
			action = "magic",
			target = target,
			ability = chosen_ability,
		})
	else:
		battle_manager.transition_to_state("ActionExecute", {
			battler = _active_battler,
			action = "attack",
			target = target,
		})


func _on_target_cancelled() -> void:
	_target_select.hide_targets()
	if _pending_ability:
		_pending_ability = null
		_magic_menu.show_spells(_active_battler)
	else:
		_battle_menu.show_menu()


func _on_magic_cancelled() -> void:
	_magic_menu.hide_spells()
	_battle_menu.show_menu()
