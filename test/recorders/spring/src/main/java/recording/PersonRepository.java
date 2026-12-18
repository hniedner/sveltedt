// The people as the backend's DataTablesRepository, which answers a DataTablesInput
package recording;

import org.springframework.data.jpa.datatables.repository.DataTablesRepository;

public interface PersonRepository extends DataTablesRepository<Person, String> {}
