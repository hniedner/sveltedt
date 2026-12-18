// The recording's application: the backend's repository factory for the JPA repositories, and the people loaded into
// SQLite from rows.json (PRD-W3's synthetic rows, written by test/recorders/rows.ts) at start
package recording;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.data.jpa.datatables.repository.DataTablesRepositoryFactoryBean;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;

@SpringBootApplication
@EnableJpaRepositories(repositoryFactoryBeanClass = DataTablesRepositoryFactoryBean.class)
public class Application {
  public static void main(String[] args) {
    SpringApplication.run(Application.class, args);
  }

  @Bean
  CommandLineRunner load(PersonRepository people) {
    return args -> {
      List<Object> rows = JsonParserFactory.getJsonParser().parseList(Files.readString(Path.of("rows.json")));
      for (Object row : rows) {
        Map<?, ?> fields = (Map<?, ?>) row;
        people.save(new Person(
            (String) fields.get("id"),
            (String) fields.get("name"),
            (String) fields.get("position"),
            (String) fields.get("office"),
            ((Number) fields.get("age")).intValue(),
            LocalDate.parse((String) fields.get("start")),
            ((Number) fields.get("salary")).intValue()));
      }
    };
  }
}
