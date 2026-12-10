extends SceneTree

const Stage=preload("res://campaign_stage.gd")
const Figure=preload("res://campaign_figure.gd")

var failures:=0
var stage:=Stage.new()
var people:=[{"id":"shendu","name":"小城","unit":"shield","faction":"客","role":"守将"},
	{"id":"lusu","name":"鲁肃","unit":"archer","faction":"吴","role":"谋士"},
	{"id":"lingtong","name":"凌统","unit":"cavalry","faction":"吴","role":"先锋"}]

func _initialize() -> void:
	call_deferred("run")

func check(ok:bool,description:String) -> void:
	if not ok:
		printerr(description)
		failures+=1

func run() -> void:
	root.add_child(stage)
	var ranks:=[{"id":"shendu","troops":18},{"id":"lusu","troops":7},{"id":"lingtong","troops":0}]
	var step:={"team":1,"actorId":"shendu","title":"常规出手","friendly":ranks,"enemy":{"troops":10}}
	var battle:={"id":11,"frame":step,"index":0,"attack":[150,10],"defense":[300,100],"defending":true,"enemyStyle":"archer"}
	var frame:={"view":"report","stage":{"kind":"battle","mode":"playback","officers":people,"battle":battle}}
	stage.present(frame)
	var brigade:=stage.battalions[0]
	var captain:Node3D=stage.commanders.shendu
	check(stage.commanders.size()==3 and captain.get_parent()==brigade,"The recorded commander is not attached to his own division.")
	check(stage.commanders.shendu.visible and not stage.commanders.lingtong.visible,"Zero-strength commander should not be shown.")
	check(stage.active_division==0 and stage.officer_marker.text=="小城","An ordinary player attack should mark the acting officer, including in army two.")
	stage._process(.30)
	check(brigade.position.x>Stage.FRIENDLY_X and captain.global_position.x>stage.to_global(Vector3(Stage.FRIENDLY_X+.23,0,0)).x,"The commander did not advance with the formation.")
	var field_mesh:Mesh=stage.cast[0].mesh
	var full_mesh:=Figure.new().build(people[0],stage.material,false)
	var field_triangles:=0
	var portrait_triangles:=0
	for i in field_mesh.get_surface_count():field_triangles+=floori(field_mesh.surface_get_array_index_len(i)/3.)
	for i in full_mesh.get_surface_count():portrait_triangles+=floori(full_mesh.surface_get_array_index_len(i)/3.)
	check(field_triangles<portrait_triangles*.60,"Battle model did not reduce portrait geometry.")
	check(field_mesh.surface_get_material(0).get_shader_parameter("faces")==preload("res://art/atelier/shendu-face.webp"),"Guest battle mesh lost his own face texture.")
	step.actorId=null
	step.targetId="lusu"
	step.title="敌军进攻"
	battle.index=1
	stage.present(frame)
	stage._process(.30)
	check(stage.active_division==Stage.ENEMY_LINE and stage.battalions[3].position.x<Stage.ENEMY_X,"Enemy reply should animate enemy ranks.")
	check(stage.officer_marker.text=="鲁肃","Enemy attacks should identify the recorded defender.")
	check(stage.volley.visible and stage.arrow_target.z==stage.battalions[1].position.z,"Enemy archers must shoot into the recorded target formation.")
	stage._process(.64)
	check(not stage.volley.visible,"Arrow models should disappear after impact.")
	frame.stage.mode="overview"
	battle.index=2
	battle.waveEnd=ranks
	battle.frame={"title":"全场结算","friendly":[{"id":"friendly-total","troops":100}],"enemy":{"troops":0}}
	stage.present(frame)
	check(stage.battalions[0]==brigade,"Changing tabs in the same battle rebuilt the wave.")
	check(stage.commanders.shendu.visible and not stage.commanders.lingtong.visible and not stage.battalions[3].visible,"Final army totals revived a fallen commander or enemy.")
	battle.waveEnd=[{"id":"shendu","troops":0},{"id":"lusu","troops":0},{"id":"lingtong","troops":0}]
	stage.present(frame)
	check(not captain.visible and not stage.commanders.lusu.visible and stage.battalions[1].is_visible_in_tree(),"Garrison survivors must not resurrect a named commander.")
	frame.stage.officers=[]
	battle.frame=null
	battle.erase("waveEnd")
	battle.attack=[150,10]
	battle.defense=[30,0]
	stage.present(frame)
	check(stage.commanders.is_empty() and not stage.battalions[1].visible and stage.battalions[3].visible,"Garrison-only old reports must use recorded team totals and show no officers.")
	print("Battle render regression: ",field_triangles," field triangles versus ",portrait_triangles," portrait triangles for 小城. Failures ",failures)
	quit(1 if failures else 0)
