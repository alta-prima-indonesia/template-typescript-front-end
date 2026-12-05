import { ImageResponse } from 'next/og'

import type { CSSProperties } from 'react'

export const size = {
	height: 32,
	width: 32,
}

export const contentType = 'image/png'

const iconStyle: CSSProperties = {
	alignItems: 'center',
	background: '#171717',
	borderRadius: 6,
	display: 'flex',
	height: '100%',
	justifyContent: 'center',
	width: '100%',
}

// Placeholder mark: replace with the project's logo
export default function Icon(): ImageResponse {
	return new ImageResponse(
		<div style={iconStyle}>
			<svg
				aria-hidden="true"
				height={20}
				viewBox="0 0 24 24"
				width={20}
				xmlns="http://www.w3.org/2000/svg">
				<path
					d="M12 3l9 16H3z"
					fill="#fafafa"
				/>
			</svg>
		</div>,
		{
			...size,
		},
	)
}
