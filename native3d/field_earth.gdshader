shader_type spatial;
render_mode cull_disabled, diffuse_burley;
uniform sampler2D meadow : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
varying vec3 land;
void vertex() {
	land=VERTEX;
}
void fragment() {
	vec2 p=land.xz;
	vec3 cover=texture(meadow,p*.86).rgb;
	vec3 broad=texture(meadow,p*.12+vec2(.7,.39)).rgb;
	float grit=dot(cover,vec3(.26,.56,.18));
	float bend=.5+sin(p.y*.54)*.68+sin(p.y*.16-.3)*.34;
	float road=1.-smoothstep(.23,.58,abs(p.x-bend)+.17*(grit-.35));
	vec3 loam=mix(vec3(.235,.176,.107),vec3(.45,.35,.22),clamp(grit*1.35,0.,1.));
	vec3 grass=mix(cover,broad,.18)*mix(vec3(.73,.84,.74),vec3(.99,1.04,.89),smoothstep(.0,.32,broad.g));
	ALBEDO=mix(grass,loam,road*.79)*COLOR.rgb;
	ROUGHNESS=.98;
	SPECULAR=.13;
}
