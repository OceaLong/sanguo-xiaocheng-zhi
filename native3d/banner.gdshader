shader_type spatial;
render_mode cull_disabled;
uniform vec4 dye:source_color;
void vertex() {
	VERTEX.z += sin(UV.x*8.-TIME*3.)*UV.x*.18;
	VERTEX.y += sin(UV.x*10.-TIME*2.4)*UV.x*.06;
}
void fragment() {
	float trim=step(UV.y,.055)+step(.944,UV.y);
	float line=1.-smoothstep(.012,.035,abs(abs(UV.x-.48)*.72 + abs(UV.y-.50)*.36-.15));
	ALBEDO=mix(dye.rgb,vec3(.83,.66,.34),clamp(trim+.72*line,0.,1.));
	ROUGHNESS=.94;
}
