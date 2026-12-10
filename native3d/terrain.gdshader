shader_type spatial;
uniform sampler2D meadow : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
varying vec2 location;
varying float altitude;
void vertex() {
	location=(MODEL_MATRIX*vec4(VERTEX,1.)).xz;
	altitude=VERTEX.y;
}
void fragment() {
	vec3 detail=texture(meadow,UV).rgb;
	vec3 patches=texture(meadow,mat2(vec2(.212,.147),vec2(-.147,.212))*UV+vec2(.39,.17)).rgb;
	vec3 grass=mix(detail,patches,.23)*mix(vec3(.88,.90,.80),vec3(1.13,1.05,.95),smoothstep(.03,.31,patches.g));
	float t=clamp((location.x+5.)/30.,0.,1.);
	vec2 centre=vec2(-5.+30.*t,7.+3.6*sin(3.14159*t)-3.2*t);
	float dist=length(location-centre);
	float width=.93+.10*sin(location.x*2.2)+.08*sin(location.x*5.9);
	float road=1.-smoothstep(width-.18,width+.1,dist);
	float rut=1.-smoothstep(.02,.18,abs(dist-.50));
	float mottling=dot(grass,vec3(.25,.60,.15));
	vec3 dirt=mix(vec3(.255,.207,.144),vec3(.47,.388,.258),clamp(mottling*1.65,0.,1.))*(1.-.12*rut);
	float dry=smoothstep(.48,1.8,altitude+.18*(mottling-.4));
	vec3 silt=mix(vec3(.156,.144,.099),vec3(.39,.33,.215),clamp(mottling*1.7,0.,1.));
	ALBEDO=mix(mix(silt,grass*COLOR.rgb*vec3(.93,1.02,.92),dry),dirt,road*.92);
	ROUGHNESS=.98;
	SPECULAR=.12;
}
