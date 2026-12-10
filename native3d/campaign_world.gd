extends Node3D

signal site_selected(id:int)
signal anchors_changed(camera:Camera3D,anchors:Dictionary)
const ACTIVE=Color("#e8c46b")
const ALLY=Color("#6cb399")
const RIVAL=Color("#c17559")
# West to east follows the campaign's six columns. The original western fort and
# grain depot retain their surveyed positions; eastern counties sit closer together.
const EASTING=[-5.0,25.0,43.0,59.0,75.0,92.0]
const NORTHING=[-48.0,-26.0,-4.0,34.0,58.0]
var stage
var snapshot:Dictionary={}
var ownership_signature:=[]
var marching_signature:=[]
var border_mesh:MeshInstance3D
var trails:Array[MeshInstance3D]=[]
var selected:=-1
var fortification:Node3D
var records:Dictionary={}
var positions:Dictionary={}
var pins:Dictionary={}
var selected_mesh:MeshInstance3D
var selected_ground:MeshInstance3D
var showing_atlas:=false
var atlas_return_focus:=Vector3.ZERO
var atlas_return_view:=Vector3.ZERO
var actors:Array=[]
var next_labels:=0
var following:=-1
var last_camera:=Transform3D()
var view_size:=Vector2.ZERO

func setup(scene,fort:Node3D) -> void:
	stage=scene
	fortification=fort

func _build_topology(data:Dictionary) -> void:
	var clearings:Array[Vector3]=[]
	for record in data.tiles:
		var id:=int(record.id)
		records[id]=record
		var p:=Vector3(EASTING[int(record.x)],0,NORTHING[int(record.y)])
		if id==int(data.home):
			p=Vector3(-5,0,-5)
		elif id==int(data.home)+1:
			p=Vector3(26,0,-1.3)
		# Put the southern pass on solid ground above the crossing.
		elif record.kind=="city" and absf(p.z-stage.land.river_z(p.x))<13:
			p.z=stage.land.river_z(p.x)+13
		elif record.kind=="land":
			p=_workshop_site(p)
		p.y=ground(p.x,p.z)
		positions[id]=p
		pins[id]=p+Vector3.UP*(7.5 if record.kind=="city" else 2.8)
		clearings.append(Vector3(p.x,6 if record.kind=="city" else 4.8,p.z))
	stage.land.clear_worksites(clearings)
	var builder=preload("res://village.gd").new()
	var material=fortification.get_node("FortAndQuay").mesh.surface_get_material(0)
	var outpost:Mesh=builder.outpost_mesh(false,material)
	var capital:Mesh=builder.outpost_mesh(true,material)
	builder.free()
	var yards:Dictionary={}
	for product in ["grain","wood","iron"]:
		var workshop=preload("res://campaign_sites.gd").new()
		yards[product]=workshop.make(product,material)
		workshop.free()
	for id in records:
		var tile:Dictionary=records[id]
		var p:Vector3=positions[id]
		if tile.kind=="city" and id!=int(data.home):
			var b:=MeshInstance3D.new()
			b.mesh=capital if id==int(data.enemyHome) else outpost
			b.position=p-Vector3.UP*1.65
			add_child(b)
		elif tile.kind=="land" and id!=int(data.home)+1:
			var yard:=MeshInstance3D.new()
			yard.mesh=yards.get(tile.get("product","grain"),yards.grain)
			yard.rotation.y=float(id%6)*.72
			yard.position=p
			add_child(yard)

func _workshop_site(center:Vector3) -> Vector3:
	var best:=center
	var score:=INF
	for offset:Vector2 in [Vector2.ZERO,Vector2(-2,-2),Vector2(2,-2),Vector2(-2,2),Vector2(2,2)]:
		var x:=center.x+offset.x
		var z:=center.z+offset.y
		if absf(z-stage.land.river_z(x))<11.5:
			z=stage.land.river_z(x)+signf(z-stage.land.river_z(x))*11.6
		var grade:=absf(ground(x-1.3,z)-ground(x+1.3,z))+absf(ground(x,z-1.3)-ground(x,z+1.3))+.018*offset.length()
		if grade<score:
			best=Vector3(x,0,z)
			score=grade
	return best

func apply(data:Dictionary,mode:String) -> void:
	var first:=positions.is_empty()
	snapshot=data
	if first:
		_build_topology(data)
	var owners:=[]
	for tile in data.tiles:
		records[int(tile.id)]=tile
		owners.append(tile.owner)
	if owners!=ownership_signature:
		ownership_signature=owners
		if border_mesh:
			border_mesh.queue_free()
			border_mesh=null
		var tool:=SurfaceTool.new()
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
		var count:=0
		for id in records:
			if records[id].owner in ["player","enemy"]:
				_plot(tool,id,ALLY if records[id].owner=="player" else RIVAL,.18)
				count+=1
		if count:
			border_mesh=_finish_lines(tool)
	var orders:=[data.armies,data.get("invasion")]
	var changed:=orders!=marching_signature
	if changed:
		marching_signature=orders
		for path in trails:
			path.queue_free()
		trails.clear()
		actors.clear()
		_make_armies()
	var tile_id:=int(data.get("selected",data.home))
	if first:
		focus_site(int(data.home))
		stage.distance=60
		stage.place_camera()
	if mode=="overview" and not showing_atlas:
		atlas_return_focus=stage.focus
		atlas_return_view=Vector3(stage.distance,stage.pitch,stage.yaw)
		var aspect:=get_viewport().get_visible_rect().size.aspect()
		var half_width:=132.0
		stage.distance=half_width/(tan(deg_to_rad(stage.camera.fov*.5))*aspect)
		stage.pitch=deg_to_rad(69)
		stage.yaw=0
		stage.focus=Vector3(41.0+half_width*.53,2.0,4.0)
		following=-1
		stage.place_camera()
	elif showing_atlas and mode!="overview":
		stage.focus=atlas_return_focus
		stage.distance=atlas_return_view.x
		stage.pitch=atlas_return_view.y
		stage.yaw=atlas_return_view.z
		stage.place_camera()
	showing_atlas=mode=="overview"
	if mode=="tile" or mode=="preview":
		if selected!=tile_id:
			_highlight(tile_id)
			focus_site(tile_id)
			# The open dossier occupies the right side, keep its site on the left.
			stage.focus+=Vector3(cos(stage.yaw),0,-sin(stage.yaw))*10.0
			stage.place_camera()
	elif selected!=-1:
		_highlight(-1)
	if changed and data.get("focus","")=="march":
		following=clampi(int(data.team),0,data.armies.size()-1)
		stage.distance=31
	next_labels=0

func ground(x:float,z:float) -> float:
	return maxf(stage.land.ground_y(x,z),stage.land.RIVER_LEVEL)

func _ground_point(p:Vector2,lift:float=.14) -> Vector3:
	return Vector3(p.x,ground(p.x,p.y)+lift,p.y)

func _stroke(tool:SurfaceTool,a:Vector2,b:Vector2,width:float,color:Color,lift:float=.14) -> void:
	var perp:=(b-a).normalized().orthogonal()*width*.5
	var steps:=maxi(1,ceili(a.distance_to(b)/1.0))
	for i in range(steps):
		var p:=a.lerp(b,float(i)/steps)
		var q:=a.lerp(b,float(i+1)/steps)
		for v in [p-perp,p+perp,q+perp,p-perp,q+perp,q-perp]:
			tool.set_color(color)
			tool.add_vertex(_ground_point(v,lift))

func _bounds(id:int) -> Rect2:
	var tile:Dictionary=records[id]
	return tile_bounds(int(tile.x),int(tile.y))

static func tile_bounds(x:int,y:int) -> Rect2:
	var west:float=(EASTING[x]+EASTING[x-1])*.5 if x>0 else EASTING[0]-17
	var east:float=(EASTING[x]+EASTING[x+1])*.5 if x+1<EASTING.size() else EASTING[x]+8
	var north:float=(NORTHING[y]+NORTHING[y-1])*.5 if y>0 else NORTHING[0]-11
	var south:float=(NORTHING[y]+NORTHING[y+1])*.5 if y+1<NORTHING.size() else NORTHING[y]+11
	return Rect2(west,north,east-west,south-north)

func _plot(tool:SurfaceTool,id:int,col:Color,width:float) -> void:
	var bounds:=_bounds(id)
	var loop:=[bounds.position,Vector2(bounds.end.x,bounds.position.y),bounds.end,Vector2(bounds.position.x,bounds.end.y)]
	for i in 4:
		_stroke(tool,loop[i],loop[(i+1)%4],width,col,.22 if width>.20 else .14)

func _finish_lines(tool:SurfaceTool) -> MeshInstance3D:
	var m:=StandardMaterial3D.new()
	m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	m.vertex_color_use_as_albedo=true
	m.vertex_color_is_srgb=true
	m.cull_mode=BaseMaterial3D.CULL_DISABLED
	tool.set_material(m)
	var item:=MeshInstance3D.new()
	item.mesh=tool.commit()
	item.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(item)
	return item

func _actor(index:int,from_id:int,to_id:int,start:int,end:int,troops:int) -> void:
	var offset:=Vector3(index*2.3-2,0,4)
	var from:Vector3=positions[from_id]+offset
	if from_id==int(snapshot.home):
		from=Vector3(-4+index*2.4,0,7.0+index*.7)
	var dest:Vector3=positions[to_id]+offset if start>0 else from
	var actor:Node3D=stage.army.groups[index]
	actor.visible=troops>0
	if start>0 and from_id!=to_id:
		var trail:=SurfaceTool.new()
		trail.begin(Mesh.PRIMITIVE_TRIANGLES)
		var a:=Vector2(from.x,from.z)
		var b:=Vector2(dest.x,dest.z)
		var runs:=maxi(2,ceili(a.distance_to(b)/2))
		for i in range(runs):
			_stroke(trail,a.lerp(b,float(i)/runs),a.lerp(b,(i+.60)/runs),.27,RIVAL if index==2 else ACTIVE,.26)
		trails.append(_finish_lines(trail))
		actor.rotation.y=-atan2(dest.z-from.z,dest.x-from.x)
	actors.append({"actor":actor,"from":from,"to":dest,"start":start,"end":end})

func _make_armies() -> void:
	var data:Dictionary=snapshot
	var home:=int(data.home)
	for army in data.armies:
		var task=army.busy
		var traveling:bool=task is Dictionary and task.type!="recruit" and task.get("tile")!=null and positions.has(int(task.tile))
		_actor(int(army.team),home,int(task.tile) if traveling else home,int(task.get("started",data.now)) if traveling else 0,int(task.at) if traveling else 0,int(army.troops))
	var invasion=data.get("invasion")
	if invasion is Dictionary and positions.has(int(invasion.from)) and positions.has(int(invasion.tile)):
		var fallback:=int(invasion.at)-(120000 if int(data.season.totalDays)==7 else 57600000)
		_actor(2,int(invasion.from),int(invasion.tile),int(invasion.get("started",fallback)),int(invasion.at),int(invasion.troops))
	else:
		stage.army.groups[2].hide()

func focus_site(id:int) -> void:
	var p:Vector3=positions[id]
	stage.focus=p+Vector3.UP*1.8
	if id==int(snapshot.home):
		stage.focus+=Vector3(9.0,0.0,1.0)
	stage.pitch=deg_to_rad(27)
	stage.yaw=deg_to_rad(24)

func view_camera(mode:String) -> void:
	if positions.is_empty():return
	following=-1
	if mode=="overview":
		stage.focus=Vector3(42,4,-2)
		stage.distance=118
		stage.pitch=deg_to_rad(54)
		stage.yaw=0
	else:
		focus_site(int(snapshot.home))
		stage.distance=60
	stage.place_camera()

func _highlight(id:int) -> void:
	selected=id
	if selected_mesh:
		selected_mesh.queue_free()
		selected_mesh=null
	if selected_ground:
		selected_ground.queue_free()
		selected_ground=null
	if positions.has(id):
		following=-1
		var outline:=SurfaceTool.new()
		outline.begin(Mesh.PRIMITIVE_TRIANGLES)
		_plot(outline,id,ACTIVE,.38)
		selected_mesh=_finish_lines(outline)
		var bounds:=_bounds(id)
		var surface:=PlaneMesh.new()
		surface.size=bounds.size
		surface.subdivide_width=ceili(bounds.size.x)
		surface.subdivide_depth=ceili(bounds.size.y)
		var arrays:=surface.get_mesh_arrays()
		var points:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX]
		for i in points.size():
			var p:=bounds.get_center()+Vector2(points[i].x,points[i].z)
			points[i]=_ground_point(p,.10)
		arrays[Mesh.ARRAY_VERTEX]=points
		var mesh:=ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
		var wash:=StandardMaterial3D.new()
		wash.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
		wash.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
		wash.albedo_color=Color("#e7bb6430")
		selected_ground=MeshInstance3D.new()
		selected_ground.mesh=mesh
		selected_ground.material_override=wash
		selected_ground.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(selected_ground)
	next_labels=0

func pick(screen:Vector2) -> void:
	var ray:Vector3=stage.camera.project_ray_normal(screen)
	if ray.y>=-.001:
		return
	var origin:Vector3=stage.camera.project_ray_origin(screen)
	var last:=origin
	var hit:=false
	var p:=origin
	# The first intersection matters when a ridge hides a county behind it.
	for i in range(1,181):
		p=origin+ray*i*1.6
		if p.y<=ground(p.x,p.z):
			hit=true
			break
		last=p
	if not hit:
		return
	for i in 6:
		var mid:=last.lerp(p,.5)
		if mid.y<=ground(mid.x,mid.z):
			p=mid
		else:
			last=mid
	if p.x<EASTING[0]-17 or p.x>EASTING[-1]+8 or p.z<NORTHING[0]-11 or p.z>NORTHING[-1]+11:
		return
	var nearest:=-1
	var best:=INF
	for id in records:
		var t:Dictionary=records[id]
		var d:=Vector2(p.x-EASTING[int(t.x)],p.z-NORTHING[int(t.y)]).length_squared()
		if d<best:
			best=d
			nearest=id
	if nearest>=0:
		site_selected.emit(nearest)

func update_scene(at:int) -> void:
	if positions.is_empty():
		return
	for unit in actors:
		var progress:=clampf(float(at-int(unit.start))/maxi(1,int(unit.end)-int(unit.start)),0,1) if unit.start else 0.0
		var p:Vector3=unit.from.lerp(unit.to,progress)
		p.y=ground(p.x,p.z)+.04
		if unit.start and progress<1:
			p.y+=.028*sin(Time.get_ticks_msec()*.012)
		unit.actor.position=p
	if following>=0 and following<actors.size():
		stage.focus=actors[following].actor.position+Vector3.UP*1.7
		stage.place_camera()
	if next_labels<=Time.get_ticks_msec() or last_camera!=stage.camera.transform or view_size!=get_viewport().get_visible_rect().size:
		anchors_changed.emit(stage.camera,pins)
		next_labels=Time.get_ticks_msec()+450
		last_camera=stage.camera.transform
		view_size=get_viewport().get_visible_rect().size
