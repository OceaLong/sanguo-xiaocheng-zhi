extends RefCounted

# The visible Android surface stays in Godot. Only the authoritative campaign
# engine publishes a revision or accepts an intent tied to the current revision.
var runtime: Object
var fixture := ""
var revision := ""
var world_time := 0
var visual_elapsed := 0.0

func _init() -> void:
	if OS.get_name() == "Android":
		_connect_runtime()
	else:
		for arg in OS.get_cmdline_user_args():
			if arg.begins_with("--campaign-fixture="):
				fixture = arg.trim_prefix("--campaign-fixture=")

func _connect_runtime() -> void:
	if Engine.has_singleton("JavaClassWrapper"):
		runtime=Engine.get_singleton("JavaClassWrapper").wrap("cn.chuanling.bingzhi.CampaignRuntime")

func enabled() -> bool:
	return OS.has_feature("campaign") or not fixture.is_empty()

func poll() -> Dictionary:
	var text := ""
	if runtime:
		var response = runtime.campaignFrame(revision)
		if response is String:
			text = response
	elif not fixture.is_empty() and FileAccess.file_exists(fixture):
		text = FileAccess.get_file_as_string(fixture)
	if text.is_empty():
		return {}
	var frame = JSON.parse_string(text)
	if not frame is Dictionary or not frame.has("revision") or str(frame.revision) == revision:
		return {}
	revision = str(frame.revision)
	var data=frame.get("world")
	world_time = int(data.get("now",0)) if data is Dictionary else 0
	visual_elapsed = 0.0
	return frame

func advance_visual_clock(delta:float) -> void:
	# The rules publish at least once per 30 seconds on the map. Resume/retry
	# always takes its time from the next frame, including any offline progress.
	visual_elapsed=clampf(visual_elapsed+maxf(0.0,delta),0.0,30.0)

func campaign_time() -> int:
	return world_time+int(visual_elapsed*1000.0)

func submit(id:String, value:Variant = null) -> void:
	if revision.is_empty() or id.is_empty():
		return
	var intent := {"id": id, "revision": revision}
	if value != null:
		intent["value"] = value
	_send(intent)

func retry_runtime() -> void:
	if not runtime and OS.get_name()=="Android":
		_connect_runtime()
	_send({"type":"retry-runtime"})

func _send(intent:Dictionary) -> void:
	var text := JSON.stringify(intent)
	if runtime:
		runtime.campaignAction(text)
	elif not fixture.is_empty():
		var file := FileAccess.open(fixture+".intent",FileAccess.WRITE)
		if file:
			file.store_string(text)
