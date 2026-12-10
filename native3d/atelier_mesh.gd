extends RefCounted

# Indexed surfaces let a dressed figure, a courtyard or a table render with one material.
const SILK=0
const ARMOUR=1
const HAIR=2
const METAL=3
const SKIN=4
const FACE=5
const WOOD=6
const STONE=7
const PAPER=8
const LACQUER=9
const HAIR_FIBRE=10

var points:=PackedVector3Array()
var normals:=PackedVector3Array()
var colors:=PackedColorArray()
var uvs:=PackedVector2Array()
var materials:=PackedVector2Array()
var indices:=PackedInt32Array()
var transform:=Transform3D.IDENTITY
var battlefield_lod := false

func vert(p:Vector3,n:Vector3,uv:Vector2,col:Color,kind:float,blend:float=0.) -> int:
	var id:=points.size()
	points.append(transform*p)
	normals.append((transform.basis*n).normalized())
	colors.append(col)
	uvs.append(uv)
	materials.append(Vector2(kind,blend))
	return id

func triangle(a:int,b:int,c:int) -> void:
	indices.append(a)
	indices.append(c)
	indices.append(b)

func quad(a:Vector3,b:Vector3,c:Vector3,d:Vector3,col:Color,kind:int) -> void:
	var n:=(b-a).cross(c-a).normalized()
	var i:=vert(a,n,Vector2.ZERO,col,kind)
	vert(b,n,Vector2(a.distance_to(b),0),col,kind)
	vert(c,n,Vector2(a.distance_to(b),b.distance_to(c)),col,kind)
	vert(d,n,Vector2(0,b.distance_to(c)),col,kind)
	triangle(i,i+1,i+2)
	triangle(i,i+2,i+3)

func box(center:Vector3,size:Vector3,col:Color,kind:int) -> void:
	var lo:=center-size*.5
	var hi:=center+size*.5
	var a:=Vector3(lo.x,lo.y,lo.z)
	var b:=Vector3(hi.x,lo.y,lo.z)
	var c:=Vector3(hi.x,lo.y,hi.z)
	var d:=Vector3(lo.x,lo.y,hi.z)
	var y:=Vector3.UP*size.y
	quad(a,b,c,d,col,kind)
	quad(d+y,c+y,b+y,a+y,col,kind)
	quad(d,c,c+y,d+y,col,kind)
	quad(b,a,a+y,b+y,col,kind)
	quad(a,d,d+y,a+y,col,kind)
	quad(c,b,b+y,c+y,col,kind)

func rod(a:Vector3,b:Vector3,ra:float,rb:float,col:Color,kind:int,sides:int=10) -> void:
	if battlefield_lod: sides=mini(sides,8)
	var dir:=(b-a).normalized()
	var u:=(Vector3.UP if absf(dir.y)<.9 else Vector3.RIGHT).cross(dir).normalized()
	var v:=u.cross(dir)
	var first:=points.size()
	for end in 2:
		for j in range(sides+1):
			var ang:=TAU*j/sides
			var rim:=u*cos(ang)+v*sin(ang)
			var center:=a if end==0 else b
			vert(center+rim*(ra if end==0 else rb),(rim+dir*((ra-rb)/maxf(.0001,a.distance_to(b)))).normalized(),Vector2(float(j)/sides,end),col,kind)
	for j in sides:
		var i:=first+j
		triangle(i,i+1,i+sides+1)
		triangle(i+1,i+sides+2,i+sides+1)

func ball(center:Vector3,scale_xyz:Vector3,col:Color,kind:int,sides:int=18,bands:int=10) -> void:
	if battlefield_lod:
		sides=mini(sides,12)
		bands=mini(bands,7)
	var first:=points.size()
	for j in range(bands+1):
		var phi:=PI*float(j)/bands
		for i in range(sides+1):
			var theta:=TAU*float(i)/sides
			var normal:=Vector3(sin(theta)*sin(phi),-cos(phi),cos(theta)*sin(phi))
			vert(center+normal*scale_xyz,(normal/scale_xyz).normalized(),Vector2(float(i)/sides,1.-float(j)/bands),col,kind)
	grid(first,sides,bands)

func grid(first:int,sides:int,bands:int) -> void:
	for j in bands:
		for i in sides:
			var p:=first+j*(sides+1)+i
			triangle(p,p+1,p+sides+1)
			triangle(p+1,p+sides+2,p+sides+1)

func smooth_grid_normals(first:int,sides:int,bands:int) -> void:
	for row in range(bands+1):
		for col in range(sides+1):
			var here:=first+row*(sides+1)+col
			var left:=first+row*(sides+1)+maxi(0,col-1)
			var right:=first+row*(sides+1)+mini(sides,col+1)
			var below:=first+maxi(0,row-1)*(sides+1)+col
			var above:=first+mini(bands,row+1)*(sides+1)+col
			var normal:=(points[right]-points[left]).cross(points[above]-points[below]).normalized()
			if normal.dot(normals[here])<0.:normal=-normal
			if normal.length_squared()>.5:normals[here]=normal

# Profile entries hold elevation, transverse radius, sagittal radius and forward offset.
func loft(center:Vector3,profile:Array,col:Color,kind:int,pleats:float=0.,sides:int=36) -> void:
	if battlefield_lod: sides=mini(sides,20)
	var first:=points.size()
	for j in profile.size():
		var r:Vector4=profile[j]
		var lo:Vector4=profile[maxi(0,j-1)]
		var hi:Vector4=profile[mini(profile.size()-1,j+1)]
		for i in range(sides+1):
			var angle:=TAU*i/sides
			var k:=1.+pleats*cos(12.*angle+.35*r.x)
			var p:=Vector3(r.y*sin(angle)*k,r.x,r.w+r.z*cos(angle)*k)
			var tangent:=Vector3(r.y*cos(angle)*k-12.*pleats*r.y*sin(angle)*sin(12.*angle+.35*r.x),0,-r.z*sin(angle)*k-12.*pleats*r.z*cos(angle)*sin(12.*angle+.35*r.x))
			var rise:=Vector3((hi.y-lo.y)*sin(angle),hi.x-lo.x,hi.w-lo.w+(hi.z-lo.z)*cos(angle))
			vert(center+p,tangent.cross(rise).normalized(),Vector2(float(i)/sides,float(j)/(profile.size()-1)),col,kind)
	grid(first,sides,profile.size()-1)

func finish(material:Material, soft_skin:bool=false) -> ArrayMesh:
	var arrays:=[]
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX]=points
	arrays[Mesh.ARRAY_NORMAL]=normals
	arrays[Mesh.ARRAY_COLOR]=colors
	arrays[Mesh.ARRAY_TEX_UV]=uvs
	arrays[Mesh.ARRAY_TEX_UV2]=materials
	arrays[Mesh.ARRAY_INDEX]=indices
	var result:=ArrayMesh.new()
	if soft_skin and material is ShaderMaterial:
		# The portrait albedo includes soft facial occlusion. Directional shadow
		# texels span several millimetres on this scale, so receiving those again
		# creates blocks across eyelids and noses. Keep skin lit by its normals,
		# with the cuirass and drapery retaining normal cast and received shadows.
		var skin_indices:=PackedInt32Array()
		var costume_indices:=PackedInt32Array()
		for i in range(0,indices.size(),3):
			var kind:=materials[indices[i]].x
			var bucket:=skin_indices if kind>=SKIN and kind<=FACE else costume_indices
			bucket.append(indices[i])
			bucket.append(indices[i+1])
			bucket.append(indices[i+2])
		var face_shader:=Shader.new()
		face_shader.code=(material as ShaderMaterial).shader.code.replace("render_mode ","render_mode shadows_disabled, ")
		var face_material:=material.duplicate() as ShaderMaterial
		face_material.shader=face_shader
		for bucket in [costume_indices,skin_indices]:
			if bucket.is_empty():continue
			arrays[Mesh.ARRAY_INDEX]=bucket
			result.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
			result.surface_set_material(result.get_surface_count()-1,face_material if bucket==skin_indices else material)
	elif not indices.is_empty():
		result.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
		result.surface_set_material(0,material)
	return result
