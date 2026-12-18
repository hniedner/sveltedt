// One row of the people table
package recording;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.time.LocalDate;

@Entity
public class Person {
  @Id public String id;
  public String name;
  public String position;
  public String office;
  public int age;
  public LocalDate start;
  public int salary;

  protected Person() {}

  Person(String id, String name, String position, String office, int age, LocalDate start, int salary) {
    this.id = id;
    this.name = name;
    this.position = position;
    this.office = office;
    this.age = age;
    this.start = start;
    this.salary = salary;
  }
}
