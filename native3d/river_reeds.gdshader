shader_type spatial;
render_mode cull_disabled;

void vertex() {
	vec3 anchor=MODEL_MATRIX[3].xyz;
	float breeze=sin(TIME*1.4+dot(anchor.xz,vec2(.48,.14)));
	VERTEX.x+=breeze*VERTEX.y*VERTEX.y*.05;
}
void fragment() {
	ALBEDO=COLOR.rgb;
	ROUGHNESS=.94;
	SPECULAR=.14;
}
