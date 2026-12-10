extends SceneTree
# Run with Godot --headless --path native3d --script ../tests/native-clock.gd.

class CountingLink extends "res://campaign_link.gd":
	var polls:=0
	func poll() -> Dictionary:
		polls+=1
		return {}

func _initialize() -> void:
	run.call_deferred()

func run() -> void:
	var clock=CountingLink.new()
	clock.world_time=1796868000000
	var client=preload("res://campaign_client.gd").new()
	root.add_child(client.display)
	client.display.build()
	client.link=clock
	# Stay on the recovery screen. No live renderer or real timers are needed.
	client.load_error=true
	client.load_wait=-1.0
	client._process(.045)
	client._process(.035)
	var correct:bool=clock.campaign_time()==clock.world_time+80 and clock.polls==1
	client._process(-18_446_744_073.0)
	correct=correct and clock.campaign_time()==clock.world_time+80 and clock.polls==1
	client._process(.071)
	correct=correct and clock.polls==2
	client._process(18_446_744_073.0)
	correct=correct and clock.campaign_time()==clock.world_time+30_000 and clock.polls==3
	client._process(.11)
	correct=correct and clock.campaign_time()==clock.world_time+30_000 and clock.polls==4
	client.display.free()
	client.map.free()
	client.free()
	if not correct:push_error("Campaign time or frame polling drifted outside its expected range.")
	else:print("Campaign clock and polling regressions passed.")
	quit(0 if correct else 1)
