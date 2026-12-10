extends Node3D

# The fort is static. All stonework, roof courses, beams and fittings share
# one indexed mesh, including the small structures visible from the quay.
const STONE := Color("#78766a")
const MORTAR := Color("#57594f")
const CAP := Color("#a19a83")
const TIMBER := Color("#6b4634")
const BEAM := Color("#4b382d")
const WALL := Color("#c8b694")
const TILE := Color("#475c60")
const RIDGE := Color("#718286")
const RED := Color("#844437")
const BRONZE := Color("#c2a066")
const PLANK := Color("#977654")

var surface := SurfaceTool.new()
var rng := RandomNumberGenerator.new()
var on_roof := false
var on_cloth := false

func build(terrain: Node3D = null) -> void:
	if has_node("FortAndQuay"):
		return
	rng.seed = 1577
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	_wall(Vector2(-19, -16), Vector2(9, -16))
	_wall(Vector2(-19, 6), Vector2(-19, -16))
	_wall(Vector2(9, 6), Vector2(9, -16))
	_wall(Vector2(-19, 6), Vector2(-7.4, 6))
	_wall(Vector2(-2.6, 6), Vector2(9, 6))
	for x in [-19.0, 9.0]:
		for z in [-16.0, 6.0]:
			_tower(x, z)
	_gate()
	_courtyards()
	_dock()
	_grain_depot(terrain)
	surface.index()
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://fort.gdshader")
	mat.set_shader_parameter("masonry", preload("res://art/fort-masonry.png"))
	mat.set_shader_parameter("tile", preload("res://art/fort-fired-tile.png"))
	mat.set_shader_parameter("timber", preload("res://art/fort-timber.png"))
	surface.set_material(mat)
	var buildings := MeshInstance3D.new()
	buildings.name = "FortAndQuay"
	buildings.mesh = surface.commit()
	add_child(buildings)
	var inscription := Label3D.new()
	inscription.text = "栖 鹭 府"
	inscription.font_size = 72
	inscription.pixel_size = 0.0037
	inscription.outline_size = 1
	inscription.modulate = Color("#e0c58d")
	inscription.shaded = true
	inscription.position = Vector3(-5, 4.66, 7.492)
	buildings.add_child(inscription)
	surface.clear()

# A shared mesh for the passes and the eastern capital on the strategic map.
func outpost_mesh(is_capital:bool, material:Material) -> Mesh:
	rng.seed=194 if is_capital else 833
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	var span := 5.6 if is_capital else 3.5
	_box(Vector3(0,.8,0),Vector3(span*2+1.1,2.4,span*1.65+1.0),STONE)
	var depth := span*.82
	_wall(Vector2(-span,-depth),Vector2(span,-depth))
	_wall(Vector2(-span,-depth),Vector2(-span,depth))
	_wall(Vector2(span,-depth),Vector2(span,depth))
	_wall(Vector2(-span,depth),Vector2(-1.2,depth))
	_wall(Vector2(1.2,depth),Vector2(span,depth))
	_pavilion(0,-.6,2.0,span*1.29,span*.86,2.7 if is_capital else 1.9,TILE)
	for side:float in [-1.0,1.0]:
		_tower(span*side,depth)
	if is_capital:
		_pavilion(0,-3.7,2.0,4.5,2.2,3.6,Color("#655348"))
	surface.index()
	surface.set_material(material)
	var mesh := surface.commit()
	surface.clear()
	return mesh

func _tint(color: Color, scale: float = 0.07) -> Color:
	var v := rng.randf_range(-scale, scale)
	return color.lightened(v) if v > 0.0 else color.darkened(-v)

# Inputs follow the right-hand rule. Godot uses clockwise front faces.
func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: Color) -> void:
	var n := (b - a).cross(d - a).normalized()
	var u := Vector3.RIGHT
	var v := Vector3.DOWN
	if absf(n.y) > 0.54:
		v = Vector3.BACK
	elif absf(n.x) > absf(n.z):
		u = Vector3.BACK
	var tangent := (u - n * n.dot(u)).normalized()
	var orientation := 1.0 if n.cross(tangent).dot(v) > 0 else -1.0
	var kind := 0.0
	if on_cloth:
		kind = 3.0
	elif on_roof:
		kind = 2.0
	elif color.r > color.b * 1.28 and color.g < color.r * 0.87:
		kind = 1.0
		# Beams and boards run their grain along the long axis.
		if absf((c - a).dot(v)) > 1.3 * absf((c - a).dot(u)):
			var saved := u
			u = v
			v = saved
			tangent = (u - n * n.dot(u)).normalized()
			orientation = 1.0 if n.cross(tangent).dot(v) > 0 else -1.0
	var scale_uv := 0.48 if on_roof else 0.82
	surface.set_normal(n)
	surface.set_tangent(Plane(tangent, orientation))
	surface.set_color(color)
	for p: Vector3 in [a, c, b, a, d, c]:
		surface.set_uv(Vector2(p.dot(u), p.dot(v)) * scale_uv)
		surface.set_uv2(Vector2(kind, p.y))
		surface.add_vertex(p)

func _box(center: Vector3, size: Vector3, col: Color) -> void:
	var lo := center - size * 0.5
	var hi := center + size * 0.5
	var a := Vector3(lo.x, lo.y, lo.z)
	var b := Vector3(hi.x, lo.y, lo.z)
	var c := Vector3(hi.x, lo.y, hi.z)
	var d := Vector3(lo.x, lo.y, hi.z)
	var rise := Vector3.UP * size.y
	_quad(a, b, c, d, col)
	_quad(d + rise, c + rise, b + rise, a + rise, col)
	_quad(d, c, c + rise, d + rise, col)
	_quad(b, a, a + rise, b + rise, col)
	_quad(a, d, d + rise, a + rise, col)
	_quad(c, b, b + rise, c + rise, col)

func _beam(a: Vector3, b: Vector3, width: float, color: Color) -> void:
	var dir := (b - a).normalized()
	var basis_axis := Vector3.RIGHT if absf(dir.y) > 0.93 else Vector3.UP
	var u := dir.cross(basis_axis).normalized() * width * 0.5
	var v := dir.cross(u).normalized() * width * 0.5
	var ring := [u + v, -u + v, -u - v, u - v]
	for i in range(4):
		var p: Vector3 = ring[i]
		var q: Vector3 = ring[(i + 1) % 4]
		_quad(a + p, a + q, b + q, b + p, color)
	_quad(b + u + v, b - u + v, b - u - v, b + u - v, color)

func _wall(start: Vector2, end: Vector2) -> void:
	var length := start.distance_to(end)
	var across_x := is_equal_approx(start.y, end.y)
	var middle := (start + end) * 0.5
	var origin := Vector3(middle.x, 2.0, middle.y)
	var along := Vector3.RIGHT if across_x else Vector3.BACK
	var cross_axis := Vector3.BACK if across_x else Vector3.RIGHT
	var dimensions := along * length + cross_axis * 1.17
	_box(origin + Vector3.UP * 1.24, dimensions + Vector3.UP * 2.48, MORTAR)
	var count := maxi(2, roundi(length / 1.45))
	var block_width := length / count
	for row in range(5):
		var offset := -block_width * 0.5 if row % 2 == 1 else 0.0
		for i in range(count + 1):
			var begin := maxf(0, offset + i * block_width)
			var finish := minf(length, offset + (i + 1) * block_width)
			if finish - begin < 0.04:
				continue
			var pos := origin + Vector3.UP * (0.28 + row * 0.49) + along * ((begin + finish - length) * 0.5)
			var size := along * (finish - begin - 0.025) + cross_axis * (1.38 - 0.035 * row) + Vector3.UP * 0.46
			_box(pos, size, _tint(STONE))
	_box(origin + Vector3.UP * 2.52, dimensions + cross_axis * 0.2 + Vector3.UP * 0.18, CAP)
	for side: float in [-1.0, 1.0]:
		var edge := origin + cross_axis * 0.53 * side
		_box(edge + Vector3.UP * 2.72, along * length + cross_axis * 0.23 + Vector3.UP * 0.28, STONE)
		for i in range(count):
			var pos := edge + along * ((i + 0.5) * block_width - length * 0.5) + Vector3.UP * 3.03
			_box(pos, along * 0.68 + cross_axis * 0.27 + Vector3.UP * 0.45, _tint(CAP))

# Coordinates cover a whole hipped roof. Eaves lift at the corners, and
# the shortened upper ridge closes both end slopes.
func _roof_point(o: Vector3, w: float, d: float, h: float, u: float, t: float, side: float) -> Vector3:
	return o + Vector3(u * lerpf(w * 0.5, w * 0.32, t), h * (0.65 * t + 0.35 * t * t) + 0.22 * pow(absf(u), 5) * (1.0 - t), side * d * 0.5 * (1.0 - t))

func _roof(o: Vector3, w: float, d: float, h: float, col: Color = TILE) -> void:
	on_roof = true
	var rows := 4
	var lanes := maxi(7, ceili(w / 0.33))
	for side: float in [-1.0, 1.0]:
		for i in range(lanes):
			var u := 2.0 * i / lanes - 1.0
			var next_u := 2.0 * (i + 1) / lanes - 1.0
			var tint := _tint(col, 0.056)
			for j in range(rows):
				var t := float(j) / rows
				var upper := float(j + 1) / rows
				var a := _roof_point(o, w, d, h, u, t, side)
				var b := _roof_point(o, w, d, h, next_u, t, side)
				var c := _roof_point(o, w, d, h, next_u, upper, side)
				var e := _roof_point(o, w, d, h, u, upper, side)
				if side > 0:
					_quad(a, b, c, e, tint)
				else:
					_quad(b, a, e, c, tint)
				_beam(a + Vector3.UP * 0.026, e + Vector3.UP * 0.026, 0.048, tint.lightened(0.09))
				if j == 0:
					_beam(a, b, 0.13, BEAM)
	for end: float in [-1.0, 1.0]:
		for i in range(rows):
			var t := float(i) / rows
			var t2 := float(i + 1) / rows
			var a := _roof_point(o, w, d, h, end, t, 1)
			var b := _roof_point(o, w, d, h, end, t, -1)
			var c := _roof_point(o, w, d, h, end, t2, -1)
			var e := _roof_point(o, w, d, h, end, t2, 1)
			if end > 0:
				_quad(a, b, c, e, col)
			else:
				_quad(b, a, e, c, col)
			for side: float in [-1.0, 1.0]:
				var p := _roof_point(o, w, d, h, end, t, side) + Vector3.UP * 0.08
				var q := _roof_point(o, w, d, h, end, t2, side) + Vector3.UP * 0.08
				_beam(p, q, 0.12, RIDGE)
		var ridge_tip := o + Vector3(w * 0.32 * end, h + 0.1, 0)
		_beam(ridge_tip, ridge_tip + Vector3(0.28 * end, 0.27, 0), 0.13, RIDGE)
	_box(o + Vector3.UP * (h + 0.085), Vector3(w * 0.65, 0.18, 0.18), RIDGE)
	on_roof = false

func _pavilion(x: float, z: float, base: float, w: float, d: float, h: float, roof: Color) -> void:
	var o := Vector3(x, base, z)
	_box(o + Vector3.UP * 0.14, Vector3(w + 0.44, 0.28, d + 0.44), CAP)
	_box(o + Vector3.UP * (h * 0.5 + 0.25), Vector3(w * 0.87, h, d * 0.82), WALL)
	for side: float in [-1.0, 1.0]:
		for end: float in [-1.0, 1.0]:
			_box(o + Vector3(w * 0.455 * end, h * 0.5 + 0.24, d * 0.46 * side), Vector3(0.17, h + 0.14, 0.17), RED)
		_box(o + Vector3(0, h + 0.2, d * 0.46 * side), Vector3(w + 0.26, 0.24, 0.18), TIMBER)
		_box(o + Vector3(w * 0.44 * side, h * 0.57, 0), Vector3(0.09, 0.18, d * 0.82), BEAM)
	var front := d * 0.411
	_box(o + Vector3(0, 0.3 + h * 0.38, front + 0.02), Vector3(w * 0.2, h * 0.76, 0.095), BEAM)
	for wing: float in [-1.0, 1.0]:
		var window_center := o + Vector3(wing * w * 0.275, h * 0.59 + 0.14, front + 0.065)
		_box(window_center, Vector3(w * 0.19, h * 0.42, 0.06), BEAM)
		for i in range(4):
			_box(window_center + Vector3(w * 0.05 * (i - 1.5), 0, 0.04), Vector3(0.034, h * 0.4, 0.055), PLANK)
		_box(window_center + Vector3.BACK * 0.05, Vector3(w * 0.19, 0.045, 0.05), PLANK)
	_roof(o + Vector3.UP * (h + 0.31), w + 1.05, d + 0.91, h * 0.54, roof)

func _tower(x: float, z: float) -> void:
	_box(Vector3(x, 3.38, z), Vector3(2.45, 2.76, 2.45), _tint(STONE))
	for i in range(5):
		for side: float in [-1.0, 1.0]:
			var shift := 0.29 * (-1.0 if i % 2 else 1.0)
			for span: Vector2 in [Vector2(-1.24, shift), Vector2(shift, 1.24)]:
				var mid := (span.x + span.y) * 0.5
				var run := span.y - span.x - 0.025
				_box(Vector3(x + mid, 2.26 + i * 0.535, z + side * 1.23), Vector3(run, 0.51, 0.091), _tint(STONE))
				_box(Vector3(x + side * 1.23, 2.26 + i * 0.535, z + mid), Vector3(0.091, 0.51, run), _tint(STONE))
	_box(Vector3(x, 4.81, z), Vector3(2.64, 0.26, 2.64), CAP)
	for a: float in [-0.84, 0.84]:
		for b: float in [-0.84, 0.84]:
			_box(Vector3(x + a, 5.64, z + b), Vector3(0.16, 1.64, 0.16), RED)
		_box(Vector3(x + a, 5.20, z), Vector3(0.13, 0.4, 1.85), TIMBER)
		_box(Vector3(x, 5.20, z + a), Vector3(1.85, 0.4, 0.13), TIMBER)
	_roof(Vector3(x, 6.46, z), 3.22, 3.22, 0.97)

func _gate() -> void:
	# Two heavy gate cheeks flank the open passage, with a timber gallery above.
	for side: float in [-1.0, 1.0]:
		var x := -5.0 + side * 2.19
		_box(Vector3(x, 3.51, 6), Vector3(1.38, 3.02, 2.62), STONE)
		for j in range(6):
			_box(Vector3(x, 2.25 + j * 0.52, 7.34), Vector3(1.4 if j % 2 == 0 else 1.31, 0.49, 0.15), _tint(CAP))
		_box(Vector3(-5.0 + side * 1.41, 3.17, 5.23), Vector3(0.18, 2.32, 1.36), RED)
		_box(Vector3(-5.0 + side * 1.41, 3.29, 5.23), Vector3(0.23, 0.12, 1.36), BRONZE)
		_box(Vector3(x, 4.97, 7.36), Vector3(0.35, 0.16, 0.48), BEAM)
		_lantern(Vector3(x, 4.64, 7.58))
		_banner(Vector3(x + side * 1.34, 4.1, 7.0), side)
	_box(Vector3(-5, 4.69, 6), Vector3(5.7, 0.59, 2.65), TIMBER)
	_box(Vector3(-5, 4.66, 7.38), Vector3(1.65, 0.43, 0.09), BRONZE)
	_box(Vector3(-5, 4.66, 7.44), Vector3(1.48, 0.33, 0.07), BEAM)
	_roof(Vector3(-5, 5.13, 6), 7.04, 3.68, 0.77)
	_pavilion(-5, 6, 5.58, 4.28, 1.77, 1.37, Color("#3e555b"))
	for i in range(-3, 4):
		var x := -5.0 + i * 0.66
		_box(Vector3(x, 6.03, 7.10), Vector3(0.09, 0.63, 0.095), RED)
		var bracket := Vector3(x, 6.97, 6.82)
		_beam(bracket, bracket + Vector3(0, 0.23, 0.34), 0.12, TIMBER)
		_box(bracket + Vector3(0, 0.13, 0.20), Vector3(0.36, 0.095, 0.18), RED)
	_box(Vector3(-5, 6.27, 7.11), Vector3(4.18, 0.095, 0.13), TIMBER)
	_box(Vector3(-5, 5.92, 7.11), Vector3(4.18, 0.066, 0.09), RED)

func _lantern(o: Vector3) -> void:
	for i in range(8):
		var angle := TAU * i / 8.0
		var next := TAU * (i + 1) / 8.0
		var a := Vector3(cos(angle), 0, sin(angle)) * 0.185
		var b := Vector3(cos(next), 0, sin(next)) * 0.185
		_quad(o + b - Vector3.UP * 0.17, o + a - Vector3.UP * 0.17, o + a + Vector3.UP * 0.17, o + b + Vector3.UP * 0.17, Color("#c69146"))
		_beam(o + a - Vector3.UP * 0.19, o + a + Vector3.UP * 0.19, 0.016, TIMBER)
		for s: float in [-1.0, 1.0]:
			var rise := Vector3.UP * 0.18 * s
			_beam(o + a + rise, o + b + rise, 0.038, BRONZE)
	_beam(o + Vector3.DOWN * 0.2, o + Vector3.DOWN * 0.36, 0.035, RED)

func _banner(base: Vector3, side: float) -> void:
	var top := base + Vector3.UP * 2.58
	_beam(base, top + Vector3.UP * 0.12, 0.075, TIMBER)
	for i in range(6):
		var t := i / 6.0
		var q := (i + 1) / 6.0
		var a := top + Vector3(0.79 * side * t, -0.11 * t, sin(6.2 * t) * 0.085)
		var b := top + Vector3(0.79 * side * q, -0.11 * q, sin(6.2 * q) * 0.085)
		var d := a + Vector3(-0.065 * side * t, -0.99 - 0.19 * t, sin(4.5 * t) * 0.13)
		var c := b + Vector3(-0.065 * side * q, -0.99 - 0.19 * q, sin(4.5 * q) * 0.13)
		on_cloth = true
		_quad(a, b, c, d, RED)
		_quad(b, a, d, c, RED)
		on_cloth = false
		_beam(a, b, 0.032, BRONZE)

func _courtyards() -> void:
	_box(Vector3(-5, 2.018, -4), Vector3(2.75, 0.046, 19), Color("#a39479"))
	_box(Vector3(-5, 2.05, -9.45), Vector3(9, 0.12, 6.95), CAP)
	_pavilion(-5, -10.3, 2.11, 6.65, 3.45, 2.47, Color("#535e64"))
	for side: float in [-1.0, 1.0]:
		_pavilion(-5 + side * 8.32, -10.4, 2, 4.52, 2.84, 1.6, TILE)
		_pavilion(-5 + side * 8.25, -4.72, 2, 4.74, 2.76, 1.75, Color("#566563"))
		_pavilion(-5 + side * 8.17, 1.13, 2, 4.04, 2.7, 1.47, Color("#675e55"))
		for i in range(3):
			_box(Vector3(-5 + side * 5.0, 2.4, -12.4 + i * 1.24), Vector3(0.27, 0.8, 1.22), WALL)
			_box(Vector3(-5 + side * 5.0, 2.87, -12.4 + i * 1.24), Vector3(0.41, 0.14, 1.25), TILE)
		_banner(Vector3(-5 + side * 3.1, 2.1, -6.47), side)
	for i in range(3):
		_box(Vector3(-5, 2.20 - i * 0.061, -8.11 + i * 0.235), Vector3(2, 0.22, 0.36), CAP)
	_cart(Vector3(0.52, 2, -1.62))
	_cart(Vector3(-9.72, 2, -6.04))
	var canopy := Vector3(-13.24, 2, 3.45)
	for dx: float in [-1.21, 1.21]:
		for dz: float in [-0.66, 0.66]:
			_box(canopy + Vector3(dx, 0.74, dz), Vector3(0.072, 1.48, 0.072), TIMBER)
	on_cloth = true
	for i in range(6):
		var x := -1.34 + i * 0.447
		var cloth := Color("#8e7857") if i % 2 == 0 else Color("#b3a487")
		var a := canopy + Vector3(x, 1.59, -0.79)
		var b := canopy + Vector3(x + 0.447, 1.59, -0.79)
		var drop := Vector3(0, -0.25, 1.59)
		_quad(b, a, a + drop, b + drop, cloth)
	on_cloth = false
	_box(canopy + Vector3.UP * 0.54, Vector3(2.12, 0.16, 0.75), PLANK)

func _cart(o: Vector3) -> void:
	_box(o + Vector3.UP * 0.58, Vector3(0.86, 0.15, 1.26), PLANK)
	for side: float in [-1.0, 1.0]:
		_box(o + Vector3(side * 0.39, 0.78, 0), Vector3(0.1, 0.33, 1.30), TIMBER)
		_beam(o + Vector3(side * 0.30, 0.51, 0.42), o + Vector3(side * 0.35, 0.33, 1.80), 0.07, PLANK)
		var axle := o + Vector3(side * 0.51, 0.39, -0.11)
		for i in range(10):
			var angle := TAU * i / 10.0
			var next := TAU * (i + 1) / 10.0
			var p := axle + Vector3(0, sin(angle), cos(angle)) * 0.36
			var q := axle + Vector3(0, sin(next), cos(next)) * 0.36
			_beam(axle, p, 0.042, PLANK)
			_beam(p, q, 0.068, BEAM)

func _ground(terrain: Node3D, x: float, z: float) -> float:
	return float(terrain.call("ground_y", x, z)) if terrain else 2.1

func _grain_depot(terrain: Node3D) -> void:
	# The receiving yard is north of the last waypoint. Each structure's
	# plinth reaches the low corner of the sloping river terrace.
	var x := 26.0
	var z := -1.3
	var low := _ground(terrain, x, z)
	var high := low
	for dx: float in [-2.4, 2.4]:
		for dz: float in [-1.8, 1.8]:
			var y := _ground(terrain, x + dx, z + dz)
			low = minf(low, y)
			high = maxf(high, y)
	_box(Vector3(x, (high + low) * 0.5 - 0.09, z), Vector3(4.8, high - low + 0.22, 3.6), STONE)
	_pavilion(x, z, high + 0.025, 3.9, 2.5, 1.49, Color("#63695c"))
	for i in range(2):
		var silo := Vector3(29.85 + i * 0.18, 0, -2.2 + i * 2.18)
		silo.y = _ground(terrain, silo.x, silo.z)
		_silo(silo)
	_cart(Vector3(23.26, _ground(terrain, 23.26, 0.3), 0.3))
	for i in range(5):
		var a := Vector3(22.2 + i * 1.81, 0, -4.01)
		var b := a + Vector3.RIGHT * 1.81
		a.y = _ground(terrain, a.x, a.z)
		b.y = _ground(terrain, b.x, b.z)
		_box(a + Vector3.UP * 0.44, Vector3(0.15, 1.00, 0.16), TIMBER)
		_beam(a + Vector3.UP * 0.67, b + Vector3.UP * 0.67, 0.10, PLANK)
		_beam(a + Vector3.UP * 0.34, b + Vector3.UP * 0.34, 0.10, PLANK)
		if i == 4:
			_box(b + Vector3.UP * 0.44, Vector3(0.15, 1.00, 0.16), TIMBER)

func _silo(o: Vector3) -> void:
	var tip := o + Vector3.UP * 2.43
	for i in range(14):
		var angle := TAU * i / 14.0
		var next := TAU * (i + 1) / 14.0
		var a := Vector3(cos(angle), 0, sin(angle))
		var b := Vector3(cos(next), 0, sin(next))
		var base := o + Vector3.DOWN * 0.16
		var eave := o + Vector3.UP * 1.60
		_quad(base + b * 0.73, base + a * 0.73, eave + a * 0.73, eave + b * 0.73, _tint(Color("#ab8a59")))
		_beam(o + a * 0.735, eave + a * 0.735, 0.048, TIMBER)
		for h: float in [0.40, 1.1, 1.54]:
			_beam(o + a * 0.75 + Vector3.UP * h, o + b * 0.75 + Vector3.UP * h, 0.065, BEAM)
		var roof_edge := eave + Vector3.UP * 0.045
		_quad(roof_edge + b * 0.98, roof_edge + a * 0.98, tip + 0.08 * a, tip + 0.08 * b, _tint(Color("#af905d")))
		_beam(roof_edge + a * 0.975, tip + a * 0.07, 0.04, Color("#8b7352"))
	_box(tip, Vector3(0.16, 0.17, 0.16), TIMBER)

func _dock() -> void:
	for i in range(30):
		var z := 7.72 + i * 0.31
		var top := lerpf(2.07, 0.91, clampf((z - 8.2) / 5.2, 0.0, 1.0))
		_box(Vector3(-6, top, z), Vector3(1.92, 0.15, 0.293), _tint(PLANK, 0.115))
	for x in [-6.76, -5.24]:
		for z in [9.1, 11.15, 13.25, 15.5, 16.75]:
			var head := lerpf(2.02, 0.91, clampf((z - 8.2) / 5.2, 0.0, 1.0))
			_box(Vector3(x, (head + 0.56) * 0.5 - 0.15, z), Vector3(0.17, head + 0.86, 0.18), TIMBER)
			_box(Vector3(x, head + 0.38, z), Vector3(0.195, 0.12, 0.2), BRONZE.darkened(0.22))
		_beam(Vector3(x, 2.35, 9.1), Vector3(x, 1.27, 13.25), 0.08, TIMBER)
	for i in range(13):
		_box(Vector3(-8.75 + i * 0.42, 0.91, 16.72), Vector3(0.40, 0.17, 1.50), _tint(PLANK))
	for x in [-8.85, -3.6]:
		for z in [16.03, 17.44]:
			_box(Vector3(x, 0.23, z), Vector3(0.22, 2.25, 0.24), TIMBER)
	for i in range(3):
		var c := Vector3(-8.02 + i * 0.58, 1.23, 16.77 + (i % 2) * 0.29)
		_box(c, Vector3(0.51, 0.45, 0.51), _tint(PLANK, 0.12))
		_beam(c + Vector3(-0.2, -0.19, 0.27), c + Vector3(0.2, 0.19, 0.27), 0.046, BEAM)
