// Liveness probe for the container platform; static, so it never touches the back-end
export const GET = (): Response =>
	Response.json({
		status: 'ok',
	})
