// Quote a value for use inside a PostgREST .or() filter string, so commas and
// parentheses in user input aren't read as filter syntax.
export function quotePostgrestValue(value: string) {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

// Match an opportunity by its own name or by one of the matched customers.
export function opportunitySearchFilter(search: string, customerIds: string[]) {
  const filter = `name.ilike.${quotePostgrestValue(`%${search}%`)}`
  return customerIds.length > 0 ? `${filter},customer_id.in.(${customerIds.join(',')})` : filter
}
