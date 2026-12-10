extends SceneTree

# Run with Godot's headless editor binary, without adding the source master to
# the Android resource tree. All three outputs retain glTF PBR materials and UVs.
# godot --headless --path native3d --script ../tools/prepare-tripo-officer.gd --
#   /absolute/source.glb /absolute/output_directory

const LEVELS = {"portrait":120000,"formation":45000,"battle":12000}
const HEIGHT_METRES = 1.80
var failure := ""

func _initialize() -> void:
	call_deferred("_run")

func _fail(message:String) -> void:
	failure=message
	printerr(message)

func _nodes(parent:Node) -> Array[MeshInstance3D]:
	var found:Array[MeshInstance3D]=[]
	if parent is MeshInstance3D:found.append(parent)
	for child in parent.get_children():found.append_array(_nodes(child))
	return found

func _bounds(nodes:Array[MeshInstance3D]) -> AABB:
	var bounds:=AABB()
	var started:=false
	for node in nodes:
		var local_box:=node.mesh.get_aabb()
		for corner in range(8):
			var point:=node.global_transform*local_box.get_endpoint(corner)
			if started:bounds=bounds.expand(point)
			else:
				bounds=AABB(point,Vector3.ZERO)
				started=true
	return bounds

func _count(mesh:Mesh) -> int:
	var count:=0
	for surface in range(mesh.get_surface_count()):
		var arrays:=mesh.surface_get_arrays(surface)
		var indices:PackedInt32Array=arrays[Mesh.ARRAY_INDEX]
		count+=(indices.size() if not indices.is_empty() else arrays[Mesh.ARRAY_VERTEX].size())/3
	return count

func _compact(arrays:Array, indices:PackedInt32Array) -> Array:
	var vertices:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX]
	var translation:=PackedInt32Array()
	translation.resize(vertices.size())
	translation.fill(-1)
	var unique:=PackedInt32Array()
	var mapped:=PackedInt32Array()
	mapped.resize(indices.size())
	for i in range(indices.size()):
		var old:=indices[i]
		if translation[old]<0:
			translation[old]=unique.size()
			unique.append(old)
		mapped[i]=translation[old]
	var compact:Array=[]
	compact.resize(Mesh.ARRAY_MAX)
	for kind in [Mesh.ARRAY_VERTEX,Mesh.ARRAY_NORMAL,Mesh.ARRAY_TANGENT,Mesh.ARRAY_COLOR,Mesh.ARRAY_TEX_UV,Mesh.ARRAY_TEX_UV2]:
		var source=arrays[kind]
		if source==null or source.size()==0:continue
		var stride:=4 if kind==Mesh.ARRAY_TANGENT else 1
		var selected=source.slice(0,0)
		selected.resize(unique.size()*stride)
		for i in range(unique.size()):
			for offset in range(stride):selected[i*stride+offset]=source[unique[i]*stride+offset]
		compact[kind]=selected
	compact[Mesh.ARRAY_INDEX]=mapped
	return compact

func _prepare(nodes:Array[MeshInstance3D]) -> Array:
	var prepared:Array=[]
	for node in nodes:
		var mesh:=node.mesh
		if mesh.get_blend_shape_count()>0 or node.skin!=null:
			_fail("This converter accepts an unrigged static Tripo export. Export the static textured GLB first.")
			return []
		var imported:=ImporterMesh.new()
		for surface in range(mesh.get_surface_count()):
			if mesh.surface_get_primitive_type(surface)!=Mesh.PRIMITIVE_TRIANGLES:
				_fail("Expected triangle geometry at "+str(node.name))
				return []
			var arrays:=mesh.surface_get_arrays(surface)
			for kind in [Mesh.ARRAY_CUSTOM0,Mesh.ARRAY_CUSTOM1,Mesh.ARRAY_CUSTOM2,Mesh.ARRAY_CUSTOM3,Mesh.ARRAY_BONES,Mesh.ARRAY_WEIGHTS]:
				if arrays[kind]!=null and arrays[kind].size()>0:
					_fail("Unsupported custom or skeletal vertex channel in "+str(node.name))
					return []
			var indices:PackedInt32Array=arrays[Mesh.ARRAY_INDEX]
			if indices.is_empty():
				indices.resize(arrays[Mesh.ARRAY_VERTEX].size())
				for i in range(indices.size()):indices[i]=i
				arrays[Mesh.ARRAY_INDEX]=indices
			imported.add_surface(Mesh.PRIMITIVE_TRIANGLES,arrays,[],{},node.get_active_material(surface),mesh.surface_get_name(surface))
		imported.generate_lods(25.,60.,[])
		prepared.append({"node":node,"importer":imported})
	return prepared

func _level(prepared:Array, ratio:float) -> Dictionary:
	var triangles:=0
	var vertices:=0
	for entry in prepared:
		var importer:ImporterMesh=entry.importer
		var mesh:=ArrayMesh.new()
		for surface in range(importer.get_surface_count()):
			var arrays:=importer.get_surface_arrays(surface)
			var indices:PackedInt32Array=arrays[Mesh.ARRAY_INDEX]
			var target:=maxi(4,roundi(indices.size()/3.0*ratio))
			for lod in range(importer.get_surface_lod_count(surface)):
				if indices.size()/3<=target:break
				indices=importer.get_surface_lod_indices(surface,lod)
			var compact:=_compact(arrays,indices)
			mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,compact)
			mesh.surface_set_material(surface,importer.get_surface_material(surface))
			mesh.surface_set_name(surface,importer.get_surface_name(surface))
			triangles+=indices.size()/3
			vertices+=compact[Mesh.ARRAY_VERTEX].size()
		entry.node.mesh=mesh
	return {"triangles":triangles,"vertices":vertices}

func _run() -> void:
	var args:=OS.get_cmdline_user_args()
	if args.size()!=2:
		printerr("Usage: --script ../tools/prepare-tripo-officer.gd -- /absolute/source.glb /absolute/output_directory")
		quit(2)
		return
	var source:=args[0].simplify_path()
	var output:=args[1].simplify_path()
	if not source.is_absolute_path() or not output.is_absolute_path() or source.get_extension().to_lower()!="glb":
		printerr("Supply an absolute GLB path and an absolute output directory.")
		quit(2)
		return
	var input:=GLTFDocument.new()
	var state:=GLTFState.new()
	var status:=input.append_from_file(source,state)
	if status!=OK:
		printerr("Could not read GLB: ",error_string(status))
		quit(1)
		return
	if not state.skins.is_empty() or not state.animations.is_empty():
		printerr("Export a static textured Tripo GLB for this converter. Skinned and animated masters require a rig-preserving pipeline.")
		quit(1)
		return
	var scene:=input.generate_scene(state)
	if scene==null:
		printerr("GLB contained no scene.")
		quit(1)
		return
	var actor:=Node3D.new()
	actor.name="Xiaocheng"
	root.add_child(actor)
	var placement:=Node3D.new()
	placement.name="TripoModel"
	actor.add_child(placement)
	placement.add_child(scene)
	var nodes:=_nodes(scene)
	if nodes.is_empty():
		printerr("GLB contained no mesh instances.")
		quit(1)
		return
	var bounds:=_bounds(nodes)
	if not bounds.is_finite() or bounds.size.y<0.0001:
		printerr("Model bounds have no usable vertical extent.")
		quit(1)
		return
	var total:=0
	for node in nodes:total+=_count(node.mesh)
	var prepared:=_prepare(nodes)
	if not failure.is_empty():
		quit(1)
		return
	var factor:=HEIGHT_METRES/bounds.size.y
	placement.scale=Vector3.ONE*factor
	placement.position=-Vector3(bounds.get_center().x,bounds.position.y,bounds.get_center().z)*factor
	status=DirAccess.make_dir_recursive_absolute(output)
	if status!=OK:
		printerr("Could not create output directory: ",error_string(status))
		quit(1)
		return
	var report:Dictionary={"source":source,"source_triangles":total,"source_aabb":{"position":var_to_str(bounds.position),"size":var_to_str(bounds.size)},"height_metres":HEIGHT_METRES,"forward_axis":"preserved_from_source","levels":{}}
	for level:String in LEVELS:
		var metrics:=_level(prepared,minf(1.,LEVELS[level]/float(total)))
		var document:=GLTFDocument.new()
		document.image_format="PNG"
		var exported:=GLTFState.new()
		status=document.append_from_scene(actor,exported)
		if status==OK:status=document.write_to_filesystem(exported,output.path_join("xiaocheng-"+level+".glb"))
		if status!=OK:
			printerr("Could not export ",level,": ",error_string(status))
			quit(1)
			return
		metrics["budget"]=LEVELS[level]
		metrics["file"]="xiaocheng-"+level+".glb"
		report.levels[level]=metrics
		print(level,": ",JSON.stringify(metrics))
	var file:=FileAccess.open(output.path_join("conversion.json"),FileAccess.WRITE)
	if file==null:
		printerr("Could not write conversion report.")
		quit(1)
		return
	file.store_string(JSON.stringify(report,"\t"))
	print("Converted static textured GLB. Source forward axis is preserved and requires visual inspection.")
	quit()
