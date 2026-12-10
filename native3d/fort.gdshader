shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;

// Each original repeating surface packs tangent normal XY and dry albedo
// variation into RGB. Data samplers deliberately omit source_color.
uniform sampler2D masonry : repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D timber : repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D tile : repeat_enable, filter_linear_mipmap_anisotropic;

void fragment() {
	float kind = UV2.x;
	vec3 detail;
	float bump;
	if (kind > 2.5) {
		detail = texture(masonry, UV * 6.0).rgb;
		detail.b = mix(0.62, detail.b, 0.12);
		bump = 0.12;
		ROUGHNESS = 1.0;
	} else if (kind > 1.5) {
		detail = texture(tile, UV).rgb;
		bump = 0.82;
		ROUGHNESS = clamp(0.78 + (detail.b - 0.5) * 0.18, 0.65, 0.93);
	} else if (kind > 0.5) {
		detail = texture(timber, UV).rgb;
		bump = 0.64;
		ROUGHNESS = 0.88;
	} else {
		detail = texture(masonry, UV).rgb;
		bump = 0.9;
		ROUGHNESS = 0.97;
	}
	vec3 color = COLOR.rgb;
	if (!OUTPUT_IS_SRGB) {
		color = pow(color, vec3(2.2));
	}
	float variation = 0.53 + 0.82 * detail.b;
	float damp = (1.0 - smoothstep(2.1, 3.3, UV2.y)) * (1.0 - step(0.5, kind));
	ALBEDO = color * variation * mix(vec3(1.0), vec3(0.81, 0.86, 0.76), damp);
	NORMAL_MAP = vec3(detail.rg, 1.0);
	NORMAL_MAP_DEPTH = bump;
	SPECULAR = 0.2;
}
