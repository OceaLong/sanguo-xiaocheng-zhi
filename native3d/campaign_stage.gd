extends Node3D

const Figure=preload("res://campaign_figure.gd")
const Room=preload("res://campaign_rooms.gd")
const Horse=preload("res://campaign_mount.gd")
const Sculpt=preload("res://atelier_mesh.gd")
const Village=preload("res://village.gd")
const WorldSurface=preload("res://atelier_surface.gdshader")
const Palette=preload("res://campaign_theme.gd")
const FRIENDLY_X := -.68
const ENEMY_X := .70
const ENEMY_LINE := 3
const FILE_ORDER := [2,3,1,4,0,5]

var camera:=Camera3D.new()
var sun:=DirectionalLight3D.new()
var rim:=DirectionalLight3D.new()
var set_root:=Node3D.new()
var material:=ShaderMaterial.new()
var room_material:=ShaderMaterial.new()
var fort_material:=ShaderMaterial.new()
var geometry:Dictionary={}
var figure_meshes:Dictionary={}
var scene_key:=""
var view_kind:=""
var stage_mode:=""
var cast:Array[Node3D]=[]
var battalions:Array[MultiMeshInstance3D]=[]
var division_ids:Array[String]=[]
var commanders:Dictionary={}
var officer_marker:=Label3D.new()
var marked_officer:Node3D
var stroke_duration:=.64
var volley:MeshInstance3D
var arrow_origin:=Vector3.ZERO
var arrow_target:=Vector3.ZERO
var show_volley:=false
var active_division:=-1
var battle_focus:=""
var aim:=Vector3.ZERO
var vantage:=Vector3(0,1.42,2.9)
var field_of_view:=34.
var framing_x:=.24
var previous_size:=Vector2.ZERO
var elapsed:=0.
var arrival_age:=8.
var round_key:=""
var movement:=0.
var selected_building:=""

func _ready() -> void:
	position=Vector3(0,0,-1500)
	material.shader=WorldSurface
	material.set_shader_parameter("faces",preload("res://art/atelier/faces.webp"))
	material.set_shader_parameter("wood_grain",preload("res://art/fort-timber.png"))
	material.set_shader_parameter("stone_grain",preload("res://art/fort-masonry.png"))
	room_material.shader=preload("res://architecture_surface.gdshader")
	room_material.set_shader_parameter("timber",preload("res://art/fort-timber.png"))
	room_material.set_shader_parameter("masonry",preload("res://art/fort-masonry.png"))
	fort_material.shader=preload("res://fort.gdshader")
	fort_material.set_shader_parameter("masonry",preload("res://art/fort-masonry.png"))
	fort_material.set_shader_parameter("tile",preload("res://art/fort-fired-tile.png"))
	fort_material.set_shader_parameter("timber",preload("res://art/fort-timber.png"))
	var sky:=ProceduralSkyMaterial.new()
	sky.sky_top_color=Color("#7599ad")
	sky.sky_horizon_color=Color("#a4b0b3")
	sky.ground_horizon_color=Color("#869a97")
	sky.ground_bottom_color=Color("#555a52")
	var dome:=Sky.new()
	dome.sky_material=sky
	var light:=Environment.new()
	light.background_mode=Environment.BG_SKY
	light.sky=dome
	light.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	light.ambient_light_color=Color("#a1afbf")
	light.ambient_light_energy=.39
	light.reflected_light_source=Environment.REFLECTION_SOURCE_SKY
	light.tonemap_mode=Environment.TONE_MAPPER_FILMIC
	light.tonemap_exposure=1.08
	light.tonemap_white=5.0
	light.fog_enabled=true
	light.fog_density=.023
	light.fog_light_color=Color("#b5bdaf")
	camera.environment=light
	camera.near=.045
	camera.far=52.
	add_child(camera)
	add_child(sun)
	sun.position=Vector3(-3.2,5.1,5.4)
	sun.look_at(global_position,Vector3.UP)
	sun.light_color=Color("#ffe0b2")
	sun.light_energy=.78
	sun.shadow_enabled=true
	sun.directional_shadow_max_distance=15.
	sun.shadow_bias=.016
	sun.shadow_normal_bias=.85
	sun.shadow_blur=1.7
	sun.directional_shadow_mode=DirectionalLight3D.SHADOW_ORTHOGONAL
	add_child(rim)
	rim.position=Vector3(3.6,3.1,-3.4)
	rim.look_at(global_position,Vector3.UP)
	rim.light_energy=.22
	rim.light_color=Color("#aac8e8")
	add_child(set_root)
	officer_marker.font_size=36
	officer_marker.pixel_size=.0020
	officer_marker.outline_size=8
	officer_marker.modulate=Palette.GOLD
	officer_marker.outline_modulate=Palette.DEEP
	officer_marker.billboard=BaseMaterial3D.BILLBOARD_ENABLED
	officer_marker.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	officer_marker.hide()
	add_child(officer_marker)

func _object(mesh:Mesh,pos:Vector3=Vector3.ZERO,parent:Node3D=null) -> MeshInstance3D:
	var item:=MeshInstance3D.new()
	item.mesh=mesh
	item.position=pos
	(parent if parent else set_root).add_child(item)
	return item

func _building_key(stage:Dictionary) -> String:
	var key=stage.get("building","")
	if key is Dictionary:
		key=key.get("id",key.get("key",""))
	return str(key) if key!=null else ""

func present(frame:Dictionary) -> void:
	if not is_node_ready():
		return
	show()
	camera.make_current()
	var data:Dictionary=frame.get("stage",{})
	var fallback:Dictionary={"map":"city","army":"officer","recruit":"recruit","report":"archive","duties":"duties","city":"city"}
	view_kind=str(data.get("kind",fallback.get(frame.get("view","army"),"officer")))
	stage_mode=str(data.get("mode",frame.get("mode","")))
	var people:Array=data.get("officers",[])
	var ids:=PackedStringArray()
	for person in people.slice(0,3):
		if person is Dictionary:
			ids.append(str(person.get("id","unknown"))+str(person.get("unit","")))
	var battle= data.get("battle")
	if not battle is Dictionary:
		battle={}
	var selected=_building_key(data)
	var focus_id:String=str(data.get("focusId","")) if data.get("focusId") else ""
	if view_kind=="recruit" and data.get("revealId"):
		focus_id=str(data.revealId)
	if view_kind=="city" and stage_mode=="overview":
		selected=""
	var labels:String=",".join(ids)
	if view_kind=="battle":
		labels+="|"+str(battle.get("id",""))+"|"+str(battle.get("enemyStyle",""))
	if view_kind=="city":
		labels+="|"+JSON.stringify(data.get("buildings",{}))+"|"+str(data.get("buildingLevel",0))
	var scene_mode:="" if view_kind=="battle" else stage_mode
	var key:String=view_kind+"|"+scene_mode+"|"+labels+"|"+focus_id+"|"+selected+"|"+str(data.get("zoomed",false))
	if key!=scene_key:
		scene_key=key
		cast.clear()
		battalions.clear()
		division_ids.clear()
		commanders.clear()
		marked_officer=null
		volley=null
		show_volley=false
		officer_marker.hide()
		round_key=""
		active_division=-1
		battle_focus=""
		elapsed=0
		for child in set_root.get_children():
			set_root.remove_child(child)
			child.queue_free()
		selected_building=selected
		_construct(data,people,focus_id,battle)
	if view_kind=="battle":
		_battle_frame(battle)
	_frame_camera()

func _construct(data:Dictionary,people:Array,focus_id:String,battle:Dictionary) -> void:
	var outside:=view_kind in ["city","battle"]
	var room_key:="exterior-"+str(view_kind=="city") if outside else "hall-"+view_kind
	if not geometry.has(room_key):
		var room:=Room.new()
		if outside:room.exterior(view_kind=="city")
		else:room.interior(view_kind)
		geometry[room_key]=room.finish(room_material)
	_object(geometry[room_key])
	camera.environment.fog_density=.012 if outside else .008
	camera.environment.ambient_light_energy=.37 if outside else .25
	sun.light_energy=1.13 if outside else 1.06
	rim.light_energy=.27 if outside else .36
	sun.shadow_enabled=true
	sun.directional_shadow_max_distance=15. if outside else (4.0 if data.get("zoomed",false) else 8.0)
	if not outside:
		_hall_lights()
	framing_x=.245
	if view_kind=="city":
		_city(data)
	elif view_kind=="battle":
		_battle(people,battle)
	elif view_kind=="officer" and stage_mode=="biography" and focus_id=="shendu":
		_guest_scroll()
	elif view_kind in ["stores","tactics","archive","duties"]:
		aim=Vector3(0,.68,-.10)
		vantage=Vector3(-.65,1.43,2.25)
		field_of_view=39.
		if view_kind=="duties" and not people.is_empty():
			aim=Vector3(0,.92,-.20)
			vantage=Vector3(-.70,1.53,2.66)
			field_of_view=43.
			var clerk:=_officer(people[1] if people.size()>1 else people[0],false)
			clerk.position=Vector3(.35,.01,-.73)
			clerk.rotation.y=-.31
	else:
		_gallery(data,people,focus_id)

func _hall_lights() -> void:
	# Two small warm pools read as suspended oil lanterns in every interior.
	# They share the scene root so switching pages clears their light together.
	for point:Vector3 in [Vector3(-2.48,2.35,-2.54),Vector3(.67,2.35,-2.54)]:
		var lamp:=OmniLight3D.new()
		lamp.position=point
		lamp.light_color=Color("#ffd29c")
		lamp.light_energy=.64
		lamp.omni_range=3.8
		lamp.omni_attenuation=1.6
		lamp.shadow_enabled=false
		set_root.add_child(lamp)

func _guest_scroll() -> void:
	var center:=Vector3(0,1.34,.10)
	var sheet:=QuadMesh.new()
	sheet.size=Vector2(.84,1.26)
	var ink:=StandardMaterial3D.new()
	ink.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	ink.albedo_texture=preload("res://art/atelier/shendu-scroll.webp")
	sheet.material=ink
	_object(sheet,center)
	var mount:=Sculpt.new()
	var wood:=Color("#775039")
	for height:float in [-.642,.642]:
		mount.rod(center+Vector3(-.47,height,0),center+Vector3(.47,height,0),.016,.016,wood,mount.WOOD,12)
	var peg:=center+Vector3(0,.79,-.026)
	for side:float in [-1.,1.]:
		mount.rod(peg,center+Vector3(.379*side,.64,-.016),.004,.004,Color("#b59b70"),mount.SILK,6)
	_object(mount.finish(material))
	aim=center+Vector3(0,.025,0)
	vantage=aim+Vector3(-.075,.013,2.72)
	field_of_view=37.3
	framing_x=.28

func _officer(o:Dictionary,mounted:bool,parent:Node3D=null) -> Node3D:
	var pivot:=Node3D.new()
	(parent if parent else set_root).add_child(pivot)
	var id:=str(o.get("id","zhaoyun"))
	var battlefield_lod:=view_kind=="battle"
	var key:=id+"/"+str(mounted)+"/"+str(o.get("unit",""))+("/field" if battlefield_lod else "")
	if not figure_meshes.has(key):
		if figure_meshes.size()>=15:
			figure_meshes.erase(figure_meshes.keys()[0])
		figure_meshes[key]=Figure.new().build(o,material,mounted,battlefield_lod)
	var body:=_object(figure_meshes[key],Vector3.UP*(.38 if mounted else 0.),pivot)
	if mounted:
		var horse_key:="horse/"+str(posmod(id.hash(),4))+("/field" if battlefield_lod else "")
		if not geometry.has(horse_key):
			var m:=Sculpt.new()
			m.battlefield_lod=battlefield_lod
			Horse.build(m,Color(["#6b4632","#6e5348","#99968b","#443f3c"][posmod(id.hash(),4)]),Color("#5b4840"),not battlefield_lod)
			geometry[horse_key]=m.finish(material)
		_object(geometry[horse_key],Vector3.ZERO,pivot)
	cast.append(body)
	return pivot

func _gallery(data:Dictionary,people:Array,focus_id:String) -> void:
	if people.is_empty():
		aim=Vector3(0,.82,-.5)
		vantage=Vector3(-.73,1.41,2.6)
		field_of_view=40
		return
	var first:Dictionary=people[0]
	for o in people:
		if o is Dictionary and str(o.get("id",""))==focus_id:
			first=o
			break
	var close:bool=data.get("zoomed",false)
	var mounted:=str(first.get("unit",""))=="cavalry" and not close
	var lead:=_officer(first,mounted)
	lead.rotation.y=-.64 if mounted else -.12
	if mounted:
		cast[0].set_meta("hero_turn",.34)
	var extras:=0
	if not close:
		for item in people:
			if not item is Dictionary or item.get("id")==first.get("id") or extras>=2:
				continue
			var support:=_officer(item,false)
			support.position=Vector3(-.92 if extras==0 else 1.04,0,-1.53-extras*.17)
			support.scale=Vector3.ONE*.93
			support.rotation.y=.29 if extras==0 else -.34
			extras+=1
	if close:
		aim=Vector3(0,1.48,.018)
		vantage=Vector3(-.16,1.53,1.54)
		field_of_view=31
	elif mounted:
		aim=Vector3(0,1.39,.04)
		vantage=Vector3(-.72,1.64,3.12)
		field_of_view=34. if view_kind=="officer" else 36.
	elif view_kind=="recruit" or focus_id!="":
		aim=Vector3(0,1.32,0)
		vantage=Vector3(-.22,1.43,2.18)
		field_of_view=35.
	else:
		aim=Vector3(0,1.12,-.09)
		vantage=Vector3(-.51,1.39,2.98)
		field_of_view=40.

func _city(data:Dictionary) -> void:
	var levels:Dictionary=data.get("buildings",{}) if data.get("buildings") is Dictionary else {}
	var key:=selected_building
	if key in ["farm","works","barracks"]:
		var level:=clampi(int(data.get("buildingLevel",levels.get(key,1))),1,5)
		var cache:="building/"+key+str(level)
		if not geometry.has(cache):
			var fort:=Village.new()
			fort.rng.seed=389
			fort.surface.begin(Mesh.PRIMITIVE_TRIANGLES)
			if key=="farm":
				fort._silo(Vector3(-.93,0,.30))
				fort._silo(Vector3(1.02,0,-.40))
				if level>1:fort._silo(Vector3(.12,0,-2.50))
			else:
				fort._pavilion(-.2,-.3,0,3.1,2.56,1.65,TILE_COLOR())
				if key=="works":
					fort._cart(Vector3(1.74,0,.88))
					fort._box(Vector3(-1.6,.8,.70),Vector3(.62,1.6,.61),Color("#705e4c"))
				else:
					fort._banner(Vector3(1.94,0,1.02),1.)
					fort._banner(Vector3(-1.94,0,1.02),-1.)
				if level>1:fort._pavilion(1.,-2.49,0,1.42+level*.13,1.91,1.38,TILE_COLOR())
			fort.surface.index()
			fort.surface.set_material(fort_material)
			geometry[cache]=fort.surface.commit()
			fort.free()
		var building:=_object(geometry[cache],Vector3(0,-.14,0))
		building.scale=Vector3.ONE*.44
		aim=Vector3(0,.64,-.10)
		vantage=Vector3(-1.48,1.74,3.63)
		field_of_view=39.
	else:
		if not geometry.has("walled-city"):
			var fort:=Village.new()
			fort.build()
			geometry["walled-city"]=fort.get_node("FortAndQuay").mesh
			fort.free()
		var city:=_object(geometry["walled-city"],Vector3(.80,-.46,.33))
		city.scale=Vector3.ONE*.14
		aim=Vector3(0,.47,-.22)
		vantage=Vector3(-2.30,2.46,3.96)
		field_of_view=43.

func TILE_COLOR() -> Color:
	return Color("#506468")

func _unit_mesh(style:String,enemy:bool) -> ArrayMesh:
	var key:="rank/"+style+str(enemy)
	if geometry.has(key):return geometry[key]
	var m:=Sculpt.new()
	m.battlefield_lod=true
	var dye:=Color("#83483c") if enemy else Color("#45606a")
	var shift:=.53 if style=="cavalry" else 0.
	if style=="cavalry":
		Horse.build(m,Color("#684c3e"),dye,false)
	m.transform.origin=Vector3.UP*shift
	var steel:=Color("#56626a")
	m.loft(Vector3.ZERO,[Vector4(.55,.24,.15,0),Vector4(.95,.17,.12,0),Vector4(1.20,.23,.125,0),Vector4(1.39,.26,.14,0),Vector4(1.42,.10,.085,0)],dye,m.SILK,0.,10)
	m.loft(Vector3.ZERO,[Vector4(.80,.206,.159,0),Vector4(1.02,.185,.143,0),Vector4(1.35,.245,.15,0)],steel,m.ARMOUR,0.,10)
	m.ball(Vector3(0,1.54,0),Vector3(.10,.14,.10),Color("#bc9271"),m.SKIN,9,6)
	m.loft(Vector3.ZERO,[Vector4(1.56,.115,.112,-.009),Vector4(1.63,.112,.112,-.009),Vector4(1.70,.034,.04,-.008)],steel,m.METAL,0.,10)
	for s:float in [-1.,1.]:
		var x:=s*(.30 if style=="cavalry" else .12)
		var bottom:=Vector3(x,.32 if style=="cavalry" else .06,.047)
		m.rod(Vector3(x,.82,0),bottom,.078,.05,Color("#4b4037"),m.HAIR,7)
		m.ball(bottom,Vector3(.067,.051,.101),Color("#48403a"),m.HAIR,8,4)
		m.rod(Vector3(s*.218,1.35,0),Vector3(s*.265,1.08,.072),.08,.048,dye,m.SILK,8)
	if style=="shield":
		m.ball(Vector3(-.232,1.099,.137),Vector3(.18,.278,.055),Color("#544c44"),m.WOOD,9,6)
		m.ball(Vector3(-.232,1.12,.19),Vector3(.065,.077,.022),steel,m.METAL,8,4)
	if style=="archer":
		var a:=Vector3(.31,1.12,.101)
		var hi:=a+Vector3(-.10,.39,.13)
		var lo:=a+Vector3(-.10,-.38,.13)
		m.rod(hi,a,.007,.016,Color("#92704f"),m.WOOD,6)
		m.rod(a,lo,.016,.007,Color("#92704f"),m.WOOD,6)
		m.rod(lo,hi,.003,.003,Color("#cabe94"),m.SILK,5)
	else:
		m.rod(Vector3(.29,.25,.13),Vector3(.34,2.06,.18),.012,.014,Color("#77604a"),m.WOOD,7)
		m.rod(Vector3(.34,2.06,.18),Vector3(.345,2.26,.19),.032,.001,steel,m.METAL,6)
	geometry[key]=m.finish(material)
	return geometry[key]

# Ranks stay instanced. Only officers identified in the recorded wave receive
# their own costume, face and mount. Their pivot follows the parent formation.
func _battle(people:Array,battle:Dictionary) -> void:
	if not geometry.has("volley"):
		var arrows:=Sculpt.new()
		for index in 5:
			var tail:=Vector3((index%3-1)*.059,index*.014,(index%2)*.05)
			var tip:=tail+Vector3.BACK*.167
			arrows.rod(tail,tip,.0035,.003,Color("#79553b"),arrows.WOOD,5)
			arrows.rod(tip,tip+Vector3.BACK*.025,.009,.0005,Color("#a7aea2"),arrows.METAL,5)
			for axis:Vector3 in [Vector3.RIGHT,Vector3.UP]:
				arrows.quad(tail+axis*.009,tail-axis*.009,tail+Vector3.BACK*.038-axis*.002,tail+Vector3.BACK*.038+axis*.002,Color("#e2d4ac"),arrows.PAPER)
		geometry["volley"]=arrows.finish(material)
	volley=_object(geometry["volley"])
	volley.hide()
	for line in range(4):
		var enemy:=line==ENEMY_LINE
		var person:Dictionary=people[line] if not enemy and people.size()>line else {}
		var style:=str(battle.get("enemyStyle","shield")) if enemy else str(person.get("unit","shield"))
		var officer_id:=str(person.get("id",""))
		division_ids.append(officer_id)
		var mesh:=MultiMesh.new()
		mesh.transform_format=MultiMesh.TRANSFORM_3D
		mesh.mesh=_unit_mesh(style,enemy)
		mesh.instance_count=36
		mesh.visible_instance_count=0
		var node:=MultiMeshInstance3D.new()
		node.multimesh=mesh
		node.set_meta("unit",style)
		node.position=Vector3(ENEMY_X if enemy else FRIENDLY_X,-.13,0. if enemy else (line-1)*.66)
		set_root.add_child(node)
		battalions.append(node)
		for i in mesh.instance_count:
			var depth:=floori(i/6.)
			var file:int=FILE_ORDER[i%6]
			var pos:=Vector3(depth*.158*(1. if enemy else -1.),0,(file-2.5)*(.231 if enemy else .099))
			var basis:=Basis(Vector3.UP,-PI*.5 if enemy else PI*.5).scaled(Vector3.ONE*.162)
			mesh.set_instance_transform(i,Transform3D(basis,pos))
		if not officer_id.is_empty():
			var commander:=_officer(person,style=="cavalry",node)
			commander.position=Vector3(.23,0,.08)
			commander.scale=Vector3.ONE*.28
			commander.rotation.y=1.15
			commander.set_meta("officer_name",str(person.get("name","")))
			commander.set_meta("marker_height",.68 if style=="cavalry" else .59)
			commanders[officer_id]=commander
		node.hide()
	framing_x=.251

func _battle_frame(battle:Dictionary) -> void:
	var record:Dictionary=battle.frame if battle.get("frame") is Dictionary else {}
	var ranks:Array=record.get("friendly",[])
	var rivals:Dictionary=record.enemy if record.get("enemy") is Dictionary else {}
	var defenders:bool=battle.get("defending",false)
	var friendly_pair:Array=battle.get("defense" if defenders else "attack",[])
	var enemy_pair:Array=battle.get("attack" if defenders else "defense",[])
	var enemy_alive:=int(rivals.get("troops",enemy_pair[1] if enemy_pair.size()==2 else 0))
	var friendly_alive:=0
	for rank in ranks:
		friendly_alive+=int(rank.get("troops",0))
	var combined:bool=ranks.is_empty() or ranks[0].get("id","")=="friendly-total"
	if ranks.is_empty() and friendly_pair.size()==2:
		friendly_alive=int(friendly_pair[1])
	if combined:
		ranks=battle.get("waveEnd",[])
	var counts:Dictionary={}
	var identified:=0
	for rank in ranks:
		var id:=str(rank.get("id",""))
		if commanders.has(id):
			counts[id]=int(rank.get("troops",0))
			identified+=int(counts[id])
	for i in battalions.size():
		var id:=division_ids[i]
		var known_count:=int(counts.get(id,0)) if friendly_alive>0 else 0
		var remaining:=enemy_alive if i==ENEMY_LINE else known_count
		# Settlement may include a garrison or another army with no identities
		# on this wave. Those survivors use ordinary soldiers only.
		if combined and i==1:
			remaining+=maxi(0,friendly_alive-identified)
		battalions[i].visible=remaining>0
		battalions[i].multimesh.visible_instance_count=clampi(ceili(sqrt(maxi(0,remaining))*1.65),0,36)
		if commanders.has(id):
			var commander:Node3D=commanders[id]
			commander.visible=known_count>0
			commander.rotation.y=.57 if enemy_alive==0 else 1.15

	var focus:="both"
	if enemy_alive==0 and friendly_alive>0:
		focus="friendly"
	elif friendly_alive==0 and enemy_alive>0:
		focus="enemy"
	if battle_focus!=focus:
		battle_focus=focus
		if focus=="both":
			aim=Vector3(-.03,.08,-.05)
			vantage=aim+Vector3(-.30,1.39,3.88)
			field_of_view=43.
		else:
			var x:=-.74 if focus=="friendly" else .97
			aim=Vector3(x,.20,-.03)
			vantage=aim+Vector3(.60,.85,2.19)
			field_of_view=42.

	var actor_id:=str(record.get("actorId",""))
	var target_id:=str(record.get("targetId",""))
	var focus_id:=target_id if commanders.has(target_id) else actor_id
	var signature:=str(battle.get("index",0))+"|"+actor_id+"|"+target_id+"|"+str(record.get("title",""))
	if signature!=round_key:
		round_key=signature
		active_division=ENEMY_LINE if commanders.has(target_id) else division_ids.find(actor_id)
		if actor_id=="" and not commanders.has(target_id):
			active_division=-1
		arrival_age=0
		movement=.28 if record.get("action",false) or active_division==ENEMY_LINE else .18
		show_volley=active_division>=0 and battalions[active_division].get_meta("unit")=="archer"
		volley.hide()
		if show_volley:
			var destination:=ENEMY_LINE if active_division!=ENEMY_LINE else division_ids.find(target_id)
			# Use deployment positions; a skipped frame may still contain the
			# preceding sword formation's animated transform.
			arrow_origin=Vector3(ENEMY_X if active_division==ENEMY_LINE else FRIENDLY_X,.12,battalions[active_division].position.z)
			arrow_target=Vector3(ENEMY_X if destination==ENEMY_LINE else FRIENDLY_X,.07,battalions[destination].position.z)
			movement=.04
	stroke_duration=.64/maxf(1.,float(battle.get("speed",1)))
	marked_officer=commanders.get(focus_id)
	officer_marker.visible=marked_officer!=null and marked_officer.is_visible_in_tree()
	if officer_marker.visible:
		officer_marker.text=str(marked_officer.get_meta("officer_name",""))

func _frame_camera() -> void:
	var size:=get_viewport().get_visible_rect().size
	if size.y<=0:return
	previous_size=size
	camera.fov=field_of_view
	var forward:=(aim-vantage).normalized()
	var right:=forward.cross(Vector3.UP).normalized()
	var half_width:=vantage.distance_to(aim)*tan(deg_to_rad(field_of_view*.5))*size.x/size.y
	var shift:=right*half_width*(1.-2.*framing_x)
	camera.position=vantage+shift
	camera.look_at(to_global(aim+shift),Vector3.UP)

func _process(delta:float) -> void:
	if not is_visible_in_tree() or not camera.current:return
	if previous_size!=get_viewport().get_visible_rect().size:_frame_camera()
	elapsed+=delta
	arrival_age+=delta
	for i in cast.size():
		cast[i].rotation.y=float(cast[i].get_meta("hero_turn",0))+.025*sin(elapsed*.60+i*.86)
		cast[i].rotation.z=.004*sin(elapsed*.93+i)
	if view_kind=="battle":
		var phase:=clampf(arrival_age/stroke_duration,0,1)
		for i in battalions.size():
			var distance:=movement*sin(PI*phase) if i==active_division else 0.0
			battalions[i].position.x=(ENEMY_X-distance) if i==ENEMY_LINE else (FRIENDLY_X+distance)
		if officer_marker.visible:
			officer_marker.position=to_local(marked_officer.global_position)+Vector3.UP*float(marked_officer.get_meta("marker_height"))
		volley.visible=show_volley and phase>.10 and phase<.92
		if volley.visible:
			var t:=(phase-.10)/.82
			volley.position=arrow_origin.lerp(arrow_target,t)+Vector3.UP*(1.24*t*(1.-t))
			var tangent:=arrow_target-arrow_origin+Vector3.UP*(1.24*(1.-2.*t))
			volley.look_at(to_global(volley.position+tangent),Vector3.UP,true)
