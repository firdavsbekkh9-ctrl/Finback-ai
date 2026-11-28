
export const publicItemColumns = `
  i.id,
  i.user_id AS "userId",
  i.type,
  i.title,
  i.category,
  i.description,
  i.location,
  i.event_date AS "eventDate",
  i.image_url AS "imageUrl",
  i.status,
  i.created_at AS "createdAt",
  u.name AS "ownerName"
`;
