// POST /api/people answers DataTables' request, read as a JSON body, with the repository, as the backend's README shows
// for POST requests; /api/people-broken does the same with the first column's data renamed to an attribute the people
// do not have, so the repository's query fails and the backend answers its error output; /api/versions answers the
// packages the build resolved (Maven's dependency list), by name
package recording;

import jakarta.validation.Valid;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.data.jpa.datatables.mapping.DataTablesInput;
import org.springframework.data.jpa.datatables.mapping.DataTablesOutput;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PeopleController {
  private final PersonRepository people;

  PeopleController(PersonRepository people) {
    this.people = people;
  }

  @PostMapping("/api/people")
  public DataTablesOutput<Person> people(@Valid @RequestBody DataTablesInput input) {
    return people.findAll(input);
  }

  @PostMapping("/api/people-broken")
  public DataTablesOutput<Person> broken(@Valid @RequestBody DataTablesInput input) {
    input.getColumns().get(0).setData("nickname");
    return people.findAll(input);
  }

  // Each line of the dependency list, "group:artifact:type[:classifier]:version:scope", as artifact by version: the
  // version is the second field from the end either way
  @GetMapping("/api/versions")
  public Map<String, String> versions() throws IOException {
    Map<String, String> versions = new TreeMap<>();
    for (String line : Files.readAllLines(Path.of("versions.txt"))) {
      String[] parts = line.trim().split(":");
      if (parts.length >= 5) versions.put(parts[0] + "/" + parts[1], parts[parts.length - 2]);
    }
    return versions;
  }
}
