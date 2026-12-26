// Offres qui intéressent un client : nouvelle colonne tableau
// interested_product_ids, avec repli sur l'ancienne colonne unique.
export function clientProductIds(client) {
  if (Array.isArray(client?.interested_product_ids) && client.interested_product_ids.length) {
    return client.interested_product_ids;
  }
  return client?.interested_product_id ? [client.interested_product_id] : [];
}
